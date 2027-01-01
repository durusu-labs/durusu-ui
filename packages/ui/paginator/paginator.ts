import { NgTemplateOutlet } from '@angular/common';
import {
    afterNextRender,
    afterRenderEffect,
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    Injector,
    input,
    model,
    output,
    signal,
    untracked,
    ViewEncapsulation
} from '@angular/core';
import { SharedResizeObserver } from '@durusu/base/observers';
import { IdGenerator, isComposingEvent } from '@durusu/base/a11y';
import { nonNegativeNumberAttribute, optionalBooleanAttribute, clamp } from '@durusu/base/utils';
import { Button, IconButton } from '@durusu/ui/button';
import { classMap } from '@durusu/ui/common';
import { Field } from '@durusu/ui/field';
import { TextInput } from '@durusu/ui/input';
import { ListOption } from '@durusu/ui/option';
import { Select } from '@durusu/ui/select';
import { injectPaginatorConfig, injectPaginatorLabels } from './paginator-config';
import { fitWindow, PageEvent, PageRange, pageWindow, PageWindowItem } from './paginator-types';

/** A step button: to the first, previous, next or last page. */
interface PaginatorStep {
    readonly type: 'first' | 'previous' | 'next' | 'last';
    /** Accessible name of the button, such as "Previous page". */
    readonly label: string;
    /** Word of the button, shown with `stepLabels`, such as "Previous". */
    readonly word: string;
    /** Path of the chevron, in a 24-unit box. */
    readonly icon: string;
    readonly enabled: boolean;
    readonly go: () => void;
}

/** Transforms a count input to a whole number of 0 or more. Unset stays unset. */
function countAttribute(value: number | string | null | undefined): number | undefined {
    const number = nonNegativeNumberAttribute(value);
    return number === undefined ? undefined : Math.floor(number);
}

/** Component that moves through a collection a page at a time. */
@Component({
    selector: 'durusu-paginator',
    exportAs: 'durusuPaginator',
    imports: [Field, Select, ListOption, TextInput, NgTemplateOutlet, Button, IconButton],
    templateUrl: './paginator.html',
    styleUrl: './paginator.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        '[class]': '_hostClasses()',
        role: 'navigation',
        '[attr.aria-label]': 'ariaLabel() ?? labels.paginator'
    }
})
export class Paginator {
    /** The host's classes. */
    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-paginator',
            modifiers: [['disabled', this.disabled()]]
        })
    );

    private readonly _config = injectPaginatorConfig();

    /** The words the paginator says. */
    protected readonly labels = injectPaginatorLabels();

    /** IDs that tie the labels to their controls. */
    protected readonly _ids = (() => {
        const id = inject(IdGenerator).nextId('duc-paginator');
        return {
            goTo: `${id}-go-to`,
            goToSuffix: `${id}-go-to-suffix`
        };
    })();

    /** Number of items in all. Defaults to `0`. */
    readonly length = input(0, {
        transform: (value: number | string | null | undefined) => countAttribute(value) ?? 0
    });

    /** Index of the page shown, from 0, kept within the pages there are. Two-way. */
    readonly pageIndex = model(0);

    /** Number of items per page. Two-way. */
    readonly pageSize = model(this._config.pageSize);

    /** Sizes the page-size select offers. `[]` hides it. Defaults to the config's. */
    readonly pageSizeOptions = input<readonly number[]>();

    /** Whether the range, "11–20 of 240", is shown. Defaults to the config's. */
    readonly showRange = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { transform: optionalBooleanAttribute }
    );

    /** Whether numbered page buttons are shown. Defaults to the config's. */
    readonly showPages = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { transform: optionalBooleanAttribute }
    );

    /** Whether buttons to the first and last pages are shown. Defaults to the config's. */
    readonly showFirstLast = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { transform: optionalBooleanAttribute }
    );

    /** Whether the steps are words rather than chevrons. Defaults to the config's. */
    readonly stepLabels = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { transform: optionalBooleanAttribute }
    );

    /** Whether a field to type a page number is shown. Defaults to the config's. */
    readonly showGoTo = input<boolean | undefined, boolean | string | null | undefined>(undefined, {
        transform: optionalBooleanAttribute
    });

    /** Number of page buttons on either side of the current one. Defaults to the config's. */
    readonly siblingCount = input<number | undefined, number | string | null | undefined>(
        undefined,
        { transform: countAttribute }
    );

    /** Number of page buttons always shown at each end. Defaults to the config's. */
    readonly boundaryCount = input<number | undefined, number | string | null | undefined>(
        undefined,
        { transform: countAttribute }
    );

    /** Accessible name of the navigation landmark. Defaults to the labels' `paginator`. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /** Whether every control of the paginator is disabled. */
    readonly disabled = input(false, { transform: booleanAttribute });

    /** Emits when the user or a method moves the page or changes its size. */
    readonly page = output<PageEvent>();

    /** Whether the range is shown, from the input or the config. */
    protected readonly _range = computed(() => this.showRange() ?? this._config.showRange);

    /** Whether the page buttons are shown, from the input or the config. */
    protected readonly _pages = computed(() => this.showPages() ?? this._config.showPages);

    /** Whether the first and last buttons are shown, from the input or the config. */
    protected readonly _firstLast = computed(
        () => this.showFirstLast() ?? this._config.showFirstLast
    );

    /** Whether the steps are to be words, from the input or the config. */
    protected readonly _stepLabels = computed(() => this.stepLabels() ?? this._config.stepLabels);

    /** Whether the page field is shown, from the input or the config. */
    protected readonly _goTo = computed(() => this.showGoTo() ?? this._config.showGoTo);

    /** Items per page in effect. A size below 1 or not finite is taken as the config's. */
    protected readonly _pageSize = computed(() => {
        const size = Math.floor(this.pageSize());
        return Number.isFinite(size) && size >= 1 ? size : this._config.pageSize;
    });

    /** Number of pages in all: 0 when there are no items. */
    readonly pageCount = computed(() => Math.ceil(this.length() / this._pageSize()));

    /** Index of the page shown, within the pages there are. */
    protected readonly _index = computed(() =>
        clamp(Math.floor(this.pageIndex()) || 0, 0, Math.max(this.pageCount() - 1, 0))
    );

    /** Whether there is a page before the one shown. */
    readonly hasPreviousPage = computed(() => this._index() > 0);

    /** Whether there is a page after the one shown. */
    readonly hasNextPage = computed(() => this._index() < this.pageCount() - 1);

    /** The steps before the pages: first, if shown, and previous. */
    protected readonly _leadingSteps = computed<readonly PaginatorStep[]>(() => {
        const enabled = this.hasPreviousPage();
        const previous: PaginatorStep = {
            type: 'previous',
            label: this.labels.previousPage,
            word: this.labels.previousStep,
            icon: 'M15 6l-6 6 6 6',
            enabled,
            go: () => this.previousPage()
        };
        if (!this._firstLast()) return [previous];
        return [
            {
                type: 'first',
                label: this.labels.firstPage,
                word: this.labels.firstStep,
                icon: 'M17 6l-6 6 6 6M7 6v12',
                enabled,
                go: () => this.firstPage()
            },
            previous
        ];
    });

    /** The steps after the pages: next, and last, if shown. */
    protected readonly _trailingSteps = computed<readonly PaginatorStep[]>(() => {
        const enabled = this.hasNextPage();
        const next: PaginatorStep = {
            type: 'next',
            label: this.labels.nextPage,
            word: this.labels.nextStep,
            icon: 'M9 6l6 6-6 6',
            enabled,
            go: () => this.nextPage()
        };
        if (!this._firstLast()) return [next];
        return [
            next,
            {
                type: 'last',
                label: this.labels.lastPage,
                word: this.labels.lastStep,
                icon: 'M7 6l6 6-6 6M17 6v12',
                enabled,
                go: () => this.lastPage()
            }
        ];
    });

    /** The select's sizes, ascending, with the current one among them. */
    protected readonly _sizeOptions = computed(() => {
        const options = this.pageSizeOptions() ?? this._config.pageSizeOptions;
        const sizes = new Set(options.filter(option => option >= 1).map(Math.floor));
        sizes.add(this._pageSize());
        return [...sizes].sort((first, second) => first - second);
    });

    /** Number of page buttons that fit beside the arrows, measured in the browser. */
    private readonly _slots = signal(Infinity);

    /** Room of the paginator, and the room its steps need as words, measured in the browser. */
    private readonly _room = signal(Infinity);
    private readonly _wordsRoom = signal(0);

    /** Whether the steps are drawn as words: chevrons take their place where words don't fit. */
    protected readonly _words = computed(
        () => this._stepLabels() && this._wordsRoom() <= this._room()
    );

    /** The page buttons to draw, trimmed where the row is narrow. */
    protected readonly _window = computed(() => {
        const [siblings, boundaries] = fitWindow(
            this.siblingCount() ?? this._config.siblingCount,
            this.boundaryCount() ?? this._config.boundaryCount,
            this._slots()
        );
        const items = pageWindow(this.pageCount(), this._index(), siblings, boundaries);
        // Too narrow for even a gap on each side: the current page alone.
        return items.length > this._slots() ? [this._index()] : items;
    });

    /** Where the user is, counted from 1. */
    protected readonly _pageRange = computed<PageRange>(() => {
        const length = this.length();
        const first = Math.min(this._index() * this._pageSize() + 1, length);
        return {
            first,
            last: Math.min(first + this._pageSize() - 1, length),
            length,
            page: this._index() + 1,
            pageCount: this.pageCount()
        };
    });

    constructor() {
        // A shrinking collection moves back to its last page as a move, so bindings follow. Not
        // with no items, as while loading.
        effect(() => {
            const pageCount = this.pageCount();
            const index = this.pageIndex();
            if (pageCount === 0 || index <= pageCount - 1) return;
            untracked(() => {
                this.pageIndex.set(pageCount - 1);
                this._emit(index);
            });
        });

        const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
        const destroyRef = inject(DestroyRef);
        const injector = inject(Injector);

        // Each slot is as wide as the widest page plus a divider; the steps take their own room.
        // Measured at full width: a row that just got narrower has squeezed its buttons.
        const measure = () => {
            const group = host.querySelector<HTMLElement>('.duc-paginator__group');
            if (!group) return;
            const pages = group.querySelectorAll<HTMLElement>('.duc-paginator__pages > li');
            group.style.minInlineSize = 'max-content';
            const gap = parseFloat(getComputedStyle(group).columnGap) || 0;
            const edges = group.offsetWidth - group.clientWidth;
            const steps = Array.from(
                group.querySelectorAll<HTMLElement>('.duc-paginator__step'),
                step => step.offsetWidth + gap
            ).reduce((sum, width) => sum + width, 0);
            const slot = Math.max(0, ...Array.from(pages, page => page.offsetWidth)) + gap;
            group.style.minInlineSize = '';
            // Not laid out, as in a hidden place.
            if (steps <= 0) return;
            this._room.set(host.clientWidth);
            // The words beside the current page alone, the least the row can be.
            if (this._words()) this._wordsRoom.set(edges + steps + slot);
            if (slot <= gap) return;
            this._slots.set(Math.floor((host.clientWidth - edges - steps + gap) / slot));
        };
        const resizes = inject(SharedResizeObserver);
        afterNextRender(() => {
            destroyRef.onDestroy(resizes.observe(host, measure));
            // The buttons change width in the same place, as when their font loads.
            const group = host.querySelector('.duc-paginator__group');
            if (group) destroyRef.onDestroy(resizes.observe(group, measure));
        });

        // A move slides the numbers from their old places. A resize or new length doesn't.
        let placed = new Map<PageWindowItem, number>();
        let placedIndex = -1;
        let placedCount = -1;
        afterRenderEffect({
            earlyRead: () => {
                const items = this._window();
                const index = this._index();
                const count = this.pageCount();
                const list = host.querySelector('.duc-paginator__pages');
                // Layout positions, since `offsetLeft` ignores a slide under way.
                const rows = Array.from(list?.children ?? [], (child, index) => ({
                    li: child as HTMLElement,
                    item: items[index] as PageWindowItem,
                    left: (child as HTMLElement).offsetLeft
                }));
                const before = placed;
                const moved = index !== placedIndex && count === placedCount;
                placed = new Map(rows.map(row => [row.item, row.left]));
                placedIndex = index;
                placedCount = count;
                return moved ? { rows, before } : null;
            },
            write: slide => {
                const move = slide();
                if (!move) return;
                const { rows, before } = move;
                // How far the row moved, which an incoming page moves with.
                const shift =
                    rows
                        .map(row => (before.get(row.item) ?? row.left) - row.left)
                        .find(distance => distance !== 0) ?? 0;
                const sliding = rows.filter(row => {
                    const from = before.get(row.item);
                    const distance = from === undefined ? shift : from - row.left;
                    if (distance === 0) return false;
                    row.li.style.transition = 'none';
                    row.li.style.translate = `${String(distance)}px`;
                    if (from === undefined) row.li.style.opacity = '0';
                    return true;
                });
                if (!sliding.length) return;
                // From the old place, then the stylesheet's transition runs.
                void host.offsetWidth;
                for (const { li } of sliding) {
                    li.style.transition = '';
                    li.style.translate = '';
                    li.style.opacity = '';
                }
            }
        });

        // Changed steps or digits change the slots at the same width, so measure again.
        effect(() => {
            this._firstLast();
            this._stepLabels();
            this._words();
            this._pages();
            this.pageCount();
            afterNextRender(measure, { injector });
        });
    }

    /** Moves to the first page. */
    firstPage(): void {
        this._go(0);
    }

    /** Moves to the previous page, if there is one. */
    previousPage(): void {
        this._go(this._index() - 1);
    }

    /** Moves to the next page, if there is one. */
    nextPage(): void {
        this._go(this._index() + 1);
    }

    /** Moves to the last page. */
    lastPage(): void {
        this._go(this.pageCount() - 1);
    }

    /** Moves to the page at `index`, from 0, kept within the pages there are. */
    goToPage(index: number): void {
        this._go(index);
    }

    /** Changes the page size, keeping the first item shown in view. */
    changePageSize(size: number): void {
        const next = Math.floor(size);
        if (!(next >= 1) || next === this._pageSize()) return;
        const previousPageIndex = this._index();
        const index = Math.floor((previousPageIndex * this._pageSize()) / next);
        this.pageSize.set(next);
        this.pageIndex.set(index);
        this._emit(previousPageIndex);
    }

    /** Applies a size the user chose in the select. */
    protected _onSizeChange(value: unknown): void {
        this.changePageSize(Number(value));
    }

    /** Moves to the page typed in the field, on Enter or blur, then shows the page it is on. */
    protected _onGoTo(event: Event): void {
        // An Enter that commits an input method's text isn't a go.
        if (event instanceof KeyboardEvent && isComposingEvent(event)) return;
        const field = event.target as HTMLInputElement;
        const typed = Number(field.value);
        if (field.value.trim() !== '' && Number.isInteger(typed)) this._go(typed - 1);
        field.value = String(this._index() + 1);
    }

    /** Moves to a page within range, and emits unless it is the page shown. */
    private _go(index: number): void {
        const target = clamp(Math.floor(index), 0, Math.max(this.pageCount() - 1, 0));
        const previousPageIndex = this._index();
        if (target === previousPageIndex) return;
        this.pageIndex.set(target);
        this._emit(previousPageIndex);
    }

    /** Emits a page event for the page now shown. */
    private _emit(previousPageIndex: number): void {
        this.page.emit({
            pageIndex: this._index(),
            previousPageIndex,
            pageSize: this._pageSize(),
            length: this.length()
        });
    }
}
