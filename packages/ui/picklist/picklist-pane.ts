import { NgTemplateOutlet } from '@angular/common';
import {
    afterEveryRender,
    afterNextRender,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    ElementRef,
    inject,
    Injector,
    input,
    signal,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { hasModifierKey, hasOnlyModifierKeys, IdGenerator, isHeldPress } from '@durusu/base/a11y';
import {
    AutoScroller,
    cloneForDrag,
    DragDropRegistry,
    DragRef,
    DropContainerRef,
    DropTarget,
    DRAG_PLACEHOLDER_CLASS,
    DRAG_PREVIEW_CLASS
} from '@durusu/base/drag-drop';
import { CompareFn, sameValue } from '@durusu/base/collections';
import { scrollableAncestor } from '@durusu/base/scrolling';
import { InputGroupModule } from '@durusu/ui/input-group';
import { InputModule } from '@durusu/ui/input';
import { Listbox, ListboxModule } from '@durusu/ui/listbox';
import { DURUSU_PICKLIST, PicklistSide } from './picklist-types';

/** The listbox's column of rows. */
const LIST = '.duc-listbox__list';

/** Rows a drag finds, in drawn order. */
const ROWS = `${LIST} > durusu-option`;

/** Classes of the row the drop line is drawn against, by side. */
const DROP_BEFORE = 'duc-picklist__drop--before';
const DROP_AFTER = 'duc-picklist__drop--after';

/** The line that stands in for the rows of an empty list. */
const STATUS = '.duc-listbox__status';

/** Class of that line while a drop would land in the list. */
const DROP_EMPTY = 'duc-picklist__drop--empty';

/**
 * One of a picklist's two lists: a listbox with a heading and filter.
 * @docs-private
 */
@Component({
    selector: 'durusu-picklist-pane',
    templateUrl: './picklist-pane.html',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    imports: [InputGroupModule, InputModule, ListboxModule, NgTemplateOutlet],
    host: { class: 'duc-picklist__pane' }
})
export class PicklistPane {
    protected readonly _picklist = inject(DURUSU_PICKLIST);
    private readonly _injector = inject(Injector);
    private readonly _registry = inject(DragDropRegistry);
    private readonly _host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /** Which list this is. */
    readonly side = input<PicklistSide>('source');

    /** The list's items, all of them. */
    readonly items = input<readonly unknown[]>([]);

    /** Name of the list, used for its heading, listbox and announcements. */
    readonly label = input('');

    protected readonly _headingId: string = inject(IdGenerator).nextId('duc-picklist-heading');

    /** Text typed in the filter. */
    readonly query = signal('');

    /** Items shown after filtering. */
    readonly visible = computed(() => {
        const query = this.query().trim();
        const items = this.items();
        return query ? items.filter(item => this._picklist._matches(item, query)) : items;
    });

    /** Selected items, including those filtered out. */
    protected readonly _value = signal<unknown>([]);

    private readonly _selectedKeys = computed(() => {
        const value = this._value();
        const values: readonly unknown[] = Array.isArray(value) ? value : [];
        return new Set(values.map(item => this._picklist._key(item)));
    });

    /** Selected, enabled items shown, in list order. */
    readonly selectedItems = computed(() => {
        const keys = this._selectedKeys();
        return this.visible().filter(
            item => keys.has(this._picklist._key(item)) && !this._isDisabled(item)
        );
    });

    /** Text of an item. */
    protected readonly _label = (item: unknown): string => this._picklist._display(item);

    /** Whether an item is disabled. */
    protected readonly _itemDisabled = (item: unknown): boolean =>
        this._picklist._isItemDisabled(item);

    /** Compares items by `trackBy` key, or by identity. */
    protected readonly _compare = computed<CompareFn>(() =>
        this._picklist._keyed()
            ? (first: unknown, second: unknown) =>
                  this._picklist._key(first) === this._picklist._key(second)
            : sameValue
    );

    private readonly _listbox = viewChild.required(Listbox);
    private readonly _listboxRef = viewChild.required(Listbox, { read: ElementRef });

    /**
     * Drop container of this list's box.
     * @docs-private
     */
    container: DropContainerRef | null = null;
    private readonly _refs = new Map<HTMLElement, DragRef>();
    private readonly _scroller = new AutoScroller();
    private _scrollable: HTMLElement | null = null;
    private _dragging = 0;
    /** Row, or empty list, the drop line is drawn against. */
    private _marked: HTMLElement | null = null;

    constructor() {
        // Captured so the picklist handles Enter and Alt+arrow before the listbox.
        const keydown = (event: KeyboardEvent) => this._onKeydown(event);
        this._host.addEventListener('keydown', keydown, true);

        afterNextRender(() => this._createContainer());
        afterEveryRender({ write: () => this._reconcile() });

        inject(DestroyRef).onDestroy(() => {
            this._host.removeEventListener('keydown', keydown, true);
            this._scroller.stop();
            for (const ref of this._refs.values()) {
                this._registry.removeItem(ref);
                ref.destroy();
            }
            if (this.container) {
                this._registry.removeContainer(this.container);
                this.container.destroy();
            }
        });
    }

    /** Selects exactly these items. Moved items aren't in the input until the next render. */
    select(items: readonly unknown[]): void {
        const enabled = items.filter(item => !this._isDisabled(item));
        this._value.set(enabled);
        this._picklist._selectionChanged(this.side(), enabled);
    }

    /** Clears the list's selection. */
    clearSelection(): void {
        if (!this._selectedKeys().size) return;
        this._value.set([]);
        this._picklist._selectionChanged(this.side(), []);
    }

    /** Whether focus is in this list. */
    hasFocus(): boolean {
        return this._host.contains(this._host.ownerDocument.activeElement);
    }

    /** Item of the focused row, if any. */
    focusedItem(): unknown {
        const option = this._optionOf(this._host.ownerDocument.activeElement);
        return option ? option.value() : undefined;
    }

    /** Focuses an item's row once the list has drawn it. */
    focusItem(item: unknown): void {
        afterNextRender(
            () => {
                const key = this._picklist._key(item);
                const index = this.visible().findIndex(each => this._picklist._key(each) === key);
                const option = this._listbox().optionList()[index];
                if (option) option.focus();
                else this._listbox().focus();
            },
            { injector: this._injector }
        );
    }

    /** Draws the drop line against a row, or hides it with `null`. */
    markDrop(target: DropTarget | null, dragged: DragRef): void {
        this._marked?.classList.remove(DROP_BEFORE, DROP_AFTER, DROP_EMPTY);
        this._marked = null;
        if (!target || !this.container) return;
        const own = this._ownsRef(dragged);
        if (own && !this._picklist._reorders(this.side())) return;
        if (!this.container.items.length) {
            this._marked = this._host.querySelector<HTMLElement>(STATUS);
            this._marked?.classList.add(DROP_EMPTY);
            return;
        }
        const ref = this.container.items[target.index];
        // A drop beside the dragged row's own place changes nothing.
        if (!ref || ref === dragged) return;
        this._marked = ref.rootElement;
        this._marked.classList.add(target.zone === 'after' ? DROP_AFTER : DROP_BEFORE);
    }

    protected _onFilterInput(event: Event): void {
        if (event.target instanceof HTMLInputElement) this.query.set(event.target.value);
    }

    /** Down arrow in the filter moves focus into the rows. */
    protected _onFilterKeydown(event: KeyboardEvent): void {
        if (event.key !== 'ArrowDown' || hasModifierKey(event)) return;
        event.preventDefault();
        this._listbox().focus();
    }

    /** Handles a selection change from the listbox. */
    protected _onSelectionChange(): void {
        this._picklist._selectionChanged(this.side(), this.selectedItems());
    }

    /** Moves a row across on double click. */
    protected _onDblclick(event: MouseEvent): void {
        const option = this._optionOf(event.target);
        if (!option || option.disabled()) return;
        this._picklist._transfer(this.side(), [option.value()]);
    }

    private _onKeydown(event: KeyboardEvent): void {
        if (this._picklist.disabled()) return;
        // The filter sits in the listbox too, and keeps its own keys.
        if (!(event.target instanceof Element) || !event.target.closest(LIST)) return;
        const { key } = event;
        if (key === 'Enter' && !hasModifierKey(event)) {
            event.preventDefault();
            event.stopPropagation();
            // Focus follows what moves, so a held key would send it back and forth.
            if (!isHeldPress(event)) this._picklist._transfer(this.side());
            return;
        }
        const step = key === 'ArrowUp' ? 'up' : key === 'ArrowDown' ? 'down' : null;
        if (step && event.altKey && hasOnlyModifierKeys(event, ['altKey'])) {
            event.preventDefault();
            event.stopPropagation();
            this._picklist._reorder(this.side(), step);
        }
    }

    protected _isDisabled(item: unknown): boolean {
        return this._picklist.disabled() || this._picklist._isItemDisabled(item);
    }

    private _optionOf(target: EventTarget | null) {
        const row = target instanceof Element ? target.closest('durusu-option') : null;
        return row
            ? this._listbox()
                  .optionList()
                  .find(option => option.id() === row.id)
            : undefined;
    }

    private _rows(): HTMLElement[] {
        const list = this._listboxRef().nativeElement as HTMLElement;
        return Array.from(list.querySelectorAll<HTMLElement>(ROWS));
    }

    private _createContainer(): void {
        const container = new DropContainerRef(this._listboxRef().nativeElement as HTMLElement, {
            orientation: 'vertical',
            mode: 'between',
            // Rows stay put; a line shows where a drop would land.
            sorting: false,
            data: this.side(),
            provideItems: () => this._orderedRefs(),
            canEnter: () => this._picklist._dragOn() && !this._picklist.disabled()
        });
        // A row dragged out leaves a blank place while over the other list. Own rows only.
        const markAway = (item: DragRef, away: boolean) => {
            if (this._ownsRef(item)) {
                item.placeholderElement?.classList.toggle('duc-picklist__placeholder--away', away);
            }
        };
        container.exited.listen(({ item }) => markAway(item, true));
        container.entered.listen(({ item }) => markAway(item, false));
        container.dropped.listen(event => {
            const from = event.previousContainer.data as PicklistSide;
            this._picklist._dropped(from, this.side(), event.item.data, event.currentIndex);
        });
        this._registry.registerContainer(container);
        this.container = container;
        this._picklist._containerReady();
        this._reconcile();
    }

    /** Syncs drag refs with the drawn rows. Not mid-drag, when they hold their geometry. */
    private _reconcile(): void {
        if (!this.container || this._dragging) return;
        const rows = this._rows();
        const drawn = new Set(rows);
        for (const [row, ref] of this._refs) {
            if (drawn.has(row)) continue;
            this._registry.removeItem(ref);
            ref.destroy();
            this._refs.delete(row);
        }
        const visible = this.visible();
        const enabled = this._picklist._dragOn() && !this._picklist.disabled();
        const refs = rows.map((row, index) => {
            let ref = this._refs.get(row);
            if (!ref) {
                ref = this._createRef(row);
                this._refs.set(row, ref);
            }
            const item = visible[index];
            ref.withConfig({ data: item });
            ref.disabled = !enabled || item === undefined || this._isDisabled(item);
            return ref;
        });
        this.container.withItems(refs);
    }

    private _createRef(row: HTMLElement): DragRef {
        const ref = new DragRef(row, {
            threshold: 4,
            // Touch still scrolls the list; dragging is for a pointer.
            touchAction: false,
            preview: source => this._buildPreview(source),
            placeholder: source => this._buildPlaceholder(source)
        });
        this._registry.registerItem(ref);
        ref.started.listen(() => {
            this._dragging++;
            this._scrollable = scrollableAncestor(row, { includeSelf: true, overflowing: true });
        });
        ref.moved.listen(event => {
            const over = this._registry.route(ref, event.point);
            this._scroller.update(
                over?.element.querySelector<HTMLElement>(LIST) ?? this._scrollable,
                event.point
            );
            over?.handleScroll();
            this._picklist._dragMoved(ref, over, event.point);
        });
        ref.released.listen(() => {
            this._dragging = Math.max(0, this._dragging - 1);
            this._scroller.stop();
            this._picklist._dragMoved(ref, null, { x: 0, y: 0 });
        });
        return ref;
    }

    /** Row that follows the pointer, in a copy of the picklist's host so it stays themed. */
    private _buildPreview(source: HTMLElement): HTMLElement {
        const picklist = this._host.closest<HTMLElement>('.duc-picklist');
        const host = source.ownerDocument.createElement('div');
        const own = picklist
            ? [...picklist.classList].filter(name => !name.startsWith('dub-'))
            : [];
        host.className = [...own, DRAG_PREVIEW_CLASS, 'duc-picklist__preview'].join(' ');
        host.style.width = `${String(source.getBoundingClientRect().width)}px`;
        host.setAttribute('aria-hidden', 'true');
        const clone = cloneForDrag(source);
        clone.removeAttribute('id');
        clone.removeAttribute('tabindex');
        clone.classList.remove(DROP_BEFORE, DROP_AFTER);
        host.appendChild(clone);
        return host;
    }

    /** Place the row leaves: its faded shape, hidden from readers. */
    private _buildPlaceholder(source: HTMLElement): HTMLElement {
        const clone = cloneForDrag(source);
        clone.classList.add(DRAG_PLACEHOLDER_CLASS, 'duc-picklist__placeholder');
        clone.removeAttribute('id');
        clone.removeAttribute('tabindex');
        clone.setAttribute('aria-hidden', 'true');
        return clone;
    }

    private _ownsRef(ref: DragRef): boolean {
        for (const own of this._refs.values()) if (own === ref) return true;
        return false;
    }

    private _orderedRefs(): DragRef[] {
        return this._rows()
            .map(row => this._refs.get(row))
            .filter((ref): ref is DragRef => ref !== undefined);
    }
}
