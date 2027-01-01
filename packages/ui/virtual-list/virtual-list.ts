import { NgTemplateOutlet } from '@angular/common';
import {
    afterNextRender,
    afterRenderEffect,
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    DestroyRef,
    DOCUMENT,
    effect,
    ElementRef,
    inject,
    input,
    isDevMode,
    linkedSignal,
    output,
    untracked,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { FixedSizeVirtualScroll, VirtualFor, VirtualScrollViewport } from '@durusu/base/scrolling';
import { SharedResizeObserver } from '@durusu/base/observers';
import {
    nonNegativeNumberAttribute,
    optionalIntegerAttribute,
    optionalStringAttribute,
    devWarning,
    valueOr
} from '@durusu/base/utils';
import { classMap, orientationAttribute } from '@durusu/ui/common';
import { Skeleton } from '@durusu/ui/skeleton';
import { injectVirtualListConfig } from './virtual-list-config';
import { itemSizeWarning, oversizedListWarning, unknownRoleWarning } from './virtual-list-errors';
import {
    VirtualListItem,
    VirtualListItemContext,
    VirtualListLoadingIndicator
} from './virtual-list-item';
import { VirtualListRange, VirtualListRole } from './virtual-list-types';

/** Largest scrollable size in pixels; Firefox's is the lowest. */
const MAX_SCROLL_SIZE = 16_000_000;

/** Size in pixels that no browser scrolls past, so rows beyond it are never made. */
const SCROLL_SIZE_LIMIT = 2 ** 25;

/** Root font size used where it cannot be read, as on the server. */
const DEFAULT_ROOT_FONT_SIZE = 16;

/** Row size used where none can be read. */
const DEFAULT_ITEM_SIZE = 40;

/** Row size pattern: a number of pixels, `px` or `rem`. */
const SIZE = /^(\d*\.?\d+)(px|rem)?$/i;

/** Widths of the default placeholder lines. */
const PLACEHOLDER_WIDTHS = ['72%', '56%', '64%', '48%'] as const;

/** Transforms `itemSize`, treating blank text as unset. */
function itemSizeAttribute(value: number | string | null | undefined): number | string | undefined {
    return typeof value === 'number' ? value : optionalStringAttribute(value);
}

/** Supported roles. */
const ROLES: Readonly<Record<VirtualListRole, true>> = { list: true, feed: true, none: true };

/** Transforms `role`, dropping unsupported values with a warning. */
function roleAttribute(value: VirtualListRole | null | undefined): VirtualListRole | undefined {
    if (value == null || (value as string) === '') return undefined;
    if (Object.prototype.hasOwnProperty.call(ROLES, value)) return value;
    devWarning(unknownRoleWarning(value, Object.keys(ROLES)));
    return undefined;
}

/** Component that renders only the rows of a list that are in view. */
@Component({
    selector: 'durusu-virtual-list',
    exportAs: 'durusuVirtualList',
    imports: [
        VirtualScrollViewport,
        FixedSizeVirtualScroll,
        VirtualFor,
        NgTemplateOutlet,
        Skeleton
    ],
    templateUrl: './virtual-list.html',
    styleUrl: './virtual-list.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        '[class]': '_hostClasses()',
        '[style.--_row-size.px]': '_size()',
        // The inner list carries the role and name, so the host's attributes would repeat them.
        '[attr.role]': 'null',
        '[attr.aria-label]': 'null',
        '[attr.aria-labelledby]': 'null'
    }
})
export class VirtualList<T> {
    private readonly _config = injectVirtualListConfig();
    private readonly _document = inject(DOCUMENT);

    /** Items of the list. `undefined` entries are drawn as placeholders. */
    readonly items = input([], { transform: valueOr<readonly (T | undefined)[]>([]) });

    /** Function that returns an item's identity, such as an ID. Defaults to reusing rows by position. */
    readonly trackBy = input<(item: T, index: number) => unknown>();

    /** Size of every row along the list. Defaults to the config's value. */
    readonly itemSize = input<number | string | undefined, number | string | null | undefined>(
        undefined,
        { transform: itemSizeAttribute }
    );

    /** Orientation of the list. Defaults to the config's value. */
    readonly orientation = input(undefined, { transform: orientationAttribute });

    /** Number of rows when more than `items` holds; the extra rows are placeholders. */
    readonly total = input<number | undefined, number | string | null | undefined>(undefined, {
        transform: optionalIntegerAttribute
    });

    /** Whether more items are loading. */
    readonly loading = input(false, { transform: booleanAttribute });

    /** Placeholder rows shown while loading. Defaults to the config's value. */
    readonly placeholderRows = input<number | undefined, number | string | null | undefined>(
        undefined,
        { transform: optionalIntegerAttribute }
    );

    /** Role of the list. Defaults to the config's value. */
    readonly role = input<VirtualListRole | undefined, VirtualListRole | null | undefined>(
        undefined,
        { transform: roleAttribute }
    );

    /** Rows rendered beyond each edge of the view. Defaults to the config's value. */
    readonly buffer = input<number | undefined, number | string | null | undefined>(undefined, {
        transform: nonNegativeNumberAttribute
    });

    /** Accessible name of the list. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /** Id of the element that labels the list. */
    readonly ariaLabelledby = input<string | undefined>(undefined, { alias: 'aria-labelledby' });

    /** Emits when the rendered rows change, so their items can load. */
    readonly rangeChange = output<VirtualListRange>();

    /** Emits when the first row in view changes. */
    readonly scrolledIndexChange = output<number>();

    protected readonly _itemTemplate = contentChild.required(VirtualListItem<T>);
    protected readonly _loadingIndicatorTemplate = contentChild(VirtualListLoadingIndicator);
    private readonly _viewport = viewChild.required(VirtualScrollViewport);

    protected readonly _orientation = computed(
        () => this.orientation() ?? this._config.orientation
    );

    /** Element one `rem` wide, whose resizes tell of a new root font size. */
    private readonly _rem = viewChild.required<ElementRef<HTMLElement>>('rem');

    /** Root font size, once read, and again when the reader changes their text size. */
    private readonly _rootFontSize = linkedSignal({
        source: () => undefined,
        computation: () => this._readRootFontSize()
    });

    /** Given row size in pixels, if readable. */
    private readonly _givenSize = computed(() => {
        const given = this.itemSize();
        return given === undefined ? undefined : this._toPixels(given);
    });

    /** Config's row size in pixels. */
    private readonly _configSize = computed(
        () => this._toPixels(this._config.itemSize) ?? DEFAULT_ITEM_SIZE
    );

    /** Row size in pixels. */
    protected readonly _size = computed(() => this._givenSize() ?? this._configSize());

    private readonly _buffer = computed(() => this.buffer() ?? this._config.buffer);

    /** Buffer beyond each edge, in pixels. */
    protected readonly _minBufferPx = computed(() => this._buffer() * this._size());

    /** Rows rendered at once when the buffer runs short. */
    protected readonly _maxBufferPx = computed(() => this._minBufferPx() * 2);

    protected readonly _role = computed(() => {
        const role = this.role() ?? this._config.role;
        return role === 'none' ? null : role;
    });

    /** Role of each row. */
    protected readonly _itemRole = computed(() => {
        const role = this._role();
        return role === 'feed' ? 'article' : role === 'list' ? 'listitem' : null;
    });

    /** Number of rows that hold items or their places. */
    private readonly _rowCount = computed(() =>
        Math.max(this.items().length, Math.max(0, this.total() ?? 0))
    );

    /** Size of the list: `total`, unknown while loading, else the items held. */
    protected readonly _setSize = computed(() => {
        if (this.total() !== undefined) return this._rowCount();
        return this.loading() && this.items().length > 0 ? -1 : this._rowCount();
    });

    /** Row indices: items, then placeholders while loading. */
    protected readonly _rows = computed((): readonly number[] => {
        let count = this._rowCount();
        if (this.loading() && this.total() === undefined) {
            count += Math.max(0, this.placeholderRows() ?? this._config.placeholderRows);
        }
        count = Math.min(count, Math.ceil(SCROLL_SIZE_LIMIT / this._size()));
        const rows = new Array<number>(count);
        for (let index = 0; index < count; index++) rows[index] = index;
        return rows;
    });

    /** Tracks rows by position unless `trackBy` is given; placeholders apart from items. */
    protected readonly _trackRow = computed(() => {
        const trackBy = this.trackBy();
        if (!trackBy) return undefined;
        return (_: number, index: number): unknown => {
            const item = untracked(this.items)[index];
            return item === undefined ? `\u0000placeholder-${index}` : trackBy(item, index);
        };
    });

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-virtual-list',
            modifiers: [this._orientation(), ['loading', this.loading()]]
        })
    );

    constructor() {
        const destroyRef = inject(DestroyRef);
        // Leave out the trailing placeholders; holes below `total` stay.
        let stop: (() => void) | undefined;
        let last: VirtualListRange | null = null;
        const emit = (range: VirtualListRange) => {
            const count = this._rowCount();
            const start = Math.min(range.start, count);
            const end = Math.min(range.end, count);
            // Rows that come and go among the placeholders at the end change nothing to load.
            if (last?.start === start && last.end === end) return;
            last = { start, end };
            this.rangeChange.emit(last);
        };
        afterRenderEffect(() => {
            const viewport = this._viewport();
            stop?.();
            stop = viewport.renderedRangeChanges.listen(emit);
            // Report a range rendered before anything listened.
            const rendered = viewport.getRenderedRange();
            if (rendered.end > 0) emit(rendered);
        });
        destroyRef.onDestroy(() => stop?.());

        const resizes = inject(SharedResizeObserver);
        afterNextRender(() => {
            const measure = () => this._rootFontSize.set(this._readRootFontSize());
            destroyRef.onDestroy(resizes.observe(this._rem().nativeElement, measure));
        });

        if (isDevMode()) {
            effect(() => {
                const given = this.itemSize();
                if (given !== undefined && this._givenSize() === undefined) {
                    devWarning(itemSizeWarning(given, `${this._configSize()}px`));
                }
            });
            effect(() => {
                const size = this._rowCount() * this._size();
                if (size > MAX_SCROLL_SIZE) devWarning(oversizedListWarning(size));
            });
        }
    }

    /** Scrolls a row to the start of the view. */
    scrollToIndex(index: number, behavior: ScrollBehavior = 'auto'): void {
        this._viewport().scrollToIndex(index, behavior);
    }

    /** Scrolls to an offset from the list's start, in pixels. */
    scrollToOffset(offset: number, behavior: ScrollBehavior = 'auto'): void {
        this._viewport().scrollToOffset(offset, behavior);
    }

    /**
     * Item context of a row, or `null` for a placeholder.
     * @docs-private
     */
    protected _context(index: number): VirtualListItemContext<T> | null {
        const item = this.items()[index];
        if (item === undefined) return null;
        const count = this._rowCount();
        return {
            $implicit: item,
            index,
            count,
            first: index === 0,
            last: index === count - 1,
            even: index % 2 === 0,
            odd: index % 2 === 1
        };
    }

    /**
     * Whether a row holds a loaded item.
     * @docs-private
     */
    protected _isItem(index: number): boolean {
        return this.items()[index] !== undefined;
    }

    /**
     * Width of the default placeholder line at a row.
     * @docs-private
     */
    protected _placeholderWidth(index: number): string {
        return PLACEHOLDER_WIDTHS[index % PLACEHOLDER_WIDTHS.length] ?? '64%';
    }

    /** Parses a row size into pixels. */
    private _toPixels(size: number | string): number | undefined {
        let pixels = Number.NaN;
        if (typeof size === 'number') {
            pixels = size;
        } else {
            const match = SIZE.exec(size.trim());
            if (match) {
                const unit = match[2]?.toLowerCase();
                pixels = Number(match[1]) * (unit === 'rem' ? this._rootFontSize() : 1);
            }
        }
        return Number.isFinite(pixels) && pixels > 0 ? pixels : undefined;
    }

    /** Root font size in pixels. */
    private _readRootFontSize(): number {
        const root = this._document.documentElement;
        const view = this._document.defaultView;
        const parsed = view ? parseFloat(view.getComputedStyle(root).fontSize) : Number.NaN;
        return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_ROOT_FONT_SIZE;
    }
}
