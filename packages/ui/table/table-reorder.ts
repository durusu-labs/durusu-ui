import {
    afterEveryRender,
    booleanAttribute,
    DestroyRef,
    Directive,
    ElementRef,
    inject,
    Injector,
    InjectionToken,
    input,
    output,
    forwardRef
} from '@angular/core';
import { LiveAnnouncer } from '@durusu/base/a11y';
import {
    AutoScroller,
    cloneForDrag,
    DragRef,
    DropContainerRef,
    DropEvent,
    KeyboardDrag
} from '@durusu/base/drag-drop';
import { scrollableAncestor } from '@durusu/base/scrolling';
import { outsideTableError, STICKY_OFFSET, TABLE_HOST } from '@durusu/base/table';
import { handleOutsideReorderError } from './table-errors';

/** Event emitted when a row is dropped. Moving the row in `data` is up to you. */
export interface RowDropEvent {
    /** Index of the row in `data` before the move. */
    previousIndex: number;
    /** Index the row should be moved to. */
    currentIndex: number;
    /** Way the row was moved: by the pointer or by the keyboard. */
    source: 'pointer' | 'keyboard';
}

/** Function that says whether a row may be picked up. */
export type RowDragPredicate<T> = (row: T, index: number) => boolean;

/** Function that says whether a row may come to rest at an index. */
export type RowDropPredicate = (index: number) => boolean;

/** Row reorder, as its drag handles see it. */
export interface RowReorderHost {
    /** Takes a handle in. */
    addHandle(handle: HTMLElement): void;
    /** Gives up a handle. */
    removeHandle(handle: HTMLElement): void;
    /** Runs a key pressed on a handle, and returns whether it was used. */
    handleKey(event: KeyboardEvent, handle: HTMLElement): boolean;
}

/** Injection token that provides the row reorder to its drag handles. */
export const DURUSU_ROW_REORDER = new InjectionToken<RowReorderHost>('DURUSU_ROW_REORDER');

/** Classes the feature puts on rows, shared with the stylesheet. */
const GRABBED_CLASS = 'duc-table__row--grabbed';
const DROP_BEFORE_CLASS = 'duc-table__row--drop-before';
const DROP_AFTER_CLASS = 'duc-table__row--drop-after';
const DRAG_PLACEHOLDER_CLASS = 'duc-table__row--drag-placeholder';
const DRAG_PREVIEW_CLASS = 'duc-table__drag-preview';

/** Selector of the table's data rows, in either layout. */
const BODY_ROW = '.duc-table__row--body';

/** Reorders a table's rows by dragging their handles. Reports where a row should go. */
@Directive({
    selector: '[durusuTable][tableRowReorder], durusu-table[tableRowReorder]',
    exportAs: 'tableRowReorder',
    host: { class: 'duc-table--reorderable' },
    providers: [{ provide: DURUSU_ROW_REORDER, useExisting: forwardRef(() => TableRowReorder) }]
})
export class TableRowReorder<T = unknown> implements RowReorderHost {
    private readonly _element = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly _table = inject(TABLE_HOST, { optional: true });
    private readonly _announcer = inject(LiveAnnouncer);

    /** Whether every row is held still, without taking the handles away. */
    readonly rowReorderDisabled = input(false, { transform: booleanAttribute });

    /** Function that says whether a row may be picked up. */
    readonly rowReorderCanDrag = input<RowDragPredicate<T> | undefined>(undefined);

    /** Function that says whether a row may come to rest at an index in the new order. */
    readonly rowReorderCanDrop = input<RowDropPredicate | undefined>(undefined);

    /** Emits where a dropped row should be moved to. */
    readonly rowDrop = output<RowDropEvent>();

    /** Drop container of the drag engine, for driving it yourself. */
    readonly container: DropContainerRef;

    private readonly _keyboard: KeyboardDrag;
    private readonly _scroller = new AutoScroller();

    /** Drag ref per rendered row, keyed by its element. */
    private readonly _refs = new Map<HTMLElement, DragRef>();
    private readonly _handles = new Set<HTMLElement>();

    /** State of the last reconcile, so an unchanged render is free. */
    private _lastRows: readonly HTMLElement[] = [];
    private _lastDraggable: readonly boolean[] = [];
    private _handleVersion = 0;
    private _lastHandleVersion = -1;

    /** Index in the table's rows of the first one rendered, as of the last reconcile. */
    private _firstIndex = 0;

    /** Whether a pointer drag is in flight. */
    private _pointerDragging = false;

    /** Scroll container of the table, resolved when a drag begins. */
    private _scrollable: HTMLElement | null = null;

    /** Row showing where a key-driven move would land. */
    private _cued: HTMLElement | null = null;
    private _source: RowDropEvent['source'] = 'pointer';

    constructor() {
        if (!this._table) throw outsideTableError('a row reorder');

        this.container = new DropContainerRef(this._element.nativeElement, {
            orientation: 'vertical',
            mode: 'between',
            provideItems: () => this._orderedRefs(),
            canSort: index => this.rowReorderCanDrop()?.(this._firstIndex + index) ?? true
        });

        this._keyboard = new KeyboardDrag({
            announce: message => void this._announcer.announce(message, 'assertive')
        });

        const stops = [
            this.container.dropped.listen(event => this._onDropped(event)),
            this._keyboard.changed.listen(state =>
                this._cue(state.container.items[state.target.index], state.target.zone)
            )
        ];

        const injector = inject(Injector);
        afterEveryRender(() => this._reconcile(), { injector });

        inject(DestroyRef).onDestroy(() => {
            for (const stop of stops) stop();
            for (const ref of this._refs.values()) ref.destroy();
            this._refs.clear();
            this._scroller.stop();
            this._keyboard.destroy();
            this.container.destroy();
        });
    }

    /**
     * Implemented as part of `RowReorderHost`.
     * @docs-private
     */
    addHandle(handle: HTMLElement): void {
        this._handles.add(handle);
        this._handleVersion++;
    }

    /**
     * Implemented as part of `RowReorderHost`.
     * @docs-private
     */
    removeHandle(handle: HTMLElement): void {
        this._handles.delete(handle);
        this._handleVersion++;
    }

    /**
     * Runs a key pressed on a handle through the keyboard driver.
     * @docs-private
     */
    handleKey(event: KeyboardEvent, handle: HTMLElement): boolean {
        const row = this._rowOf(handle);
        const ref = row ? this._refs.get(row) : undefined;
        if (!ref || ref.disabled) return false;

        this._source = 'keyboard';
        const used = this._keyboard.handleKey(event, ref);
        this._source = 'pointer';

        if (this._keyboard.isDragging) row?.classList.add(GRABBED_CLASS);
        else this._clearCue(row);
        return used;
    }

    /** Row of this table that a handle sits in. */
    private _rowOf(handle: HTMLElement): HTMLElement | null {
        const row = handle.closest<HTMLElement>(BODY_ROW);
        return row && this._refs.has(row) ? row : null;
    }

    /** Brings the drag refs in line with the rendered rows, compared in order. */
    private _reconcile(): void {
        // A drag holds measured geometry, so the next render after the drop catches up.
        if (this._dragging()) return;

        this._firstIndex = this._table?.firstRendered() ?? 0;
        const rows = this._bodyRows();
        const handles = this._handlesByRow(rows);
        const draggable = rows.map((row, index) => this._allowsDrag(row, handles, index));

        if (
            this._handleVersion === this._lastHandleVersion &&
            same(rows, this._lastRows) &&
            same(draggable, this._lastDraggable)
        ) {
            return;
        }
        this._lastRows = rows;
        this._lastDraggable = draggable;
        this._lastHandleVersion = this._handleVersion;

        const rendered = new Set(rows);
        for (const [element, ref] of this._refs) {
            if (rendered.has(element)) continue;
            ref.destroy();
            this._refs.delete(element);
        }

        const items = rows.map((row, index) => {
            let ref = this._refs.get(row);
            if (!ref) {
                ref = this._create(row);
                this._refs.set(row, ref);
            }
            ref.withConfig({ handles: handles.get(row) ?? [] });
            ref.disabled = !draggable[index];
            return ref;
        });

        this.container.withItems(items);
    }

    private _create(row: HTMLElement): DragRef {
        const ref = new DragRef(row, {
            // Sideways travel would only take the preview out of the table.
            axis: 'y',
            // The handle opts out in the stylesheet, so a touch elsewhere still scrolls.
            touchAction: false,
            preview: source => this._buildPreview(source),
            placeholder: source => this._buildPlaceholder(source)
        });
        ref.started.listen(() => {
            this._pointerDragging = true;
            // Resolved once, rather than walking the DOM on every move.
            this._scrollable = scrollableAncestor(this._element.nativeElement, {
                includeSelf: true,
                overflowing: true
            });
        });
        ref.moved.listen(event => {
            // A virtual table would take the dragged row away as it scrolled past it.
            if (!this._table?.virtual()) this._scroller.update(this._scrollable, event.point);
            // Scrolling moves the rows out from under the measured geometry.
            this.container.handleScroll();
        });
        ref.released.listen(() => {
            this._pointerDragging = false;
            this._scroller.stop();
        });
        return ref;
    }

    /** Drag refs in render order. */
    private _orderedRefs(): DragRef[] {
        return this._bodyRows()
            .map(row => this._refs.get(row))
            .filter((ref): ref is DragRef => ref !== undefined);
    }

    /** Data rows of this table, in document order. */
    private _bodyRows(): HTMLElement[] {
        const host = this._element.nativeElement;
        return Array.from(host.querySelectorAll<HTMLElement>(BODY_ROW)).filter(
            // Skips the rows of nested tables and of the preview.
            row => row.closest('.duc-table') === host
        );
    }

    /** Handles inside each rendered row. */
    private _handlesByRow(rows: readonly HTMLElement[]): Map<HTMLElement, HTMLElement[]> {
        const known = new Set(rows);
        const found = new Map<HTMLElement, HTMLElement[]>();
        for (const handle of this._handles) {
            // Checked here, so the key path refuses a disabled handle too.
            if (isDisabled(handle)) continue;
            const row = handle.closest<HTMLElement>(BODY_ROW);
            if (!row || !known.has(row)) continue;
            const existing = found.get(row);
            if (existing) existing.push(handle);
            else found.set(row, [handle]);
        }
        return found;
    }

    private _allowsDrag(
        row: HTMLElement,
        handles: ReadonlyMap<HTMLElement, HTMLElement[]>,
        index: number
    ): boolean {
        if (this.rowReorderDisabled()) return false;
        if (!handles.has(row)) return false;
        const predicate = this.rowReorderCanDrag();
        if (!predicate) return true;
        // The table renders one body row per row in view, in order.
        const place = this._firstIndex + index;
        return predicate(this._table?.rows()[place] as T, place);
    }

    private _dragging(): boolean {
        return this._pointerDragging || this._keyboard.isDragging;
    }

    private _onDropped(event: DropEvent): void {
        this._clearCue();
        if (event.previousIndex === event.currentIndex) return;
        this.rowDrop.emit({
            previousIndex: this._firstIndex + event.previousIndex,
            currentIndex: this._firstIndex + event.currentIndex,
            source: this._source
        });
    }

    /** Shows where a key-driven move would land. */
    private _cue(item: DragRef | undefined, zone: 'before' | 'into' | 'after'): void {
        this._clearCue();
        if (!item) return;
        this._cued = item.rootElement;
        this._cued.classList.add(zone === 'after' ? DROP_AFTER_CLASS : DROP_BEFORE_CLASS);
    }

    private _clearCue(grabbed?: HTMLElement | null): void {
        this._cued?.classList.remove(DROP_BEFORE_CLASS, DROP_AFTER_CLASS);
        this._cued = null;
        grabbed?.classList.remove(GRABBED_CLASS);
    }

    /** Copy of the row the pointer carries, in a host of the same kind so it keeps its layout. */
    private _buildPreview(source: HTMLElement): HTMLElement {
        const document = source.ownerDocument;
        const native = this._table?.isNative() === true;
        const rect = source.getBoundingClientRect();
        const clone = cloneForDrag(source);
        clone.classList.remove('duc-table__row--sticky', 'duc-table__row--pinned');
        clone.style.removeProperty(STICKY_OFFSET);

        const host = document.createElement(native ? 'table' : 'durusu-table');
        // The table's own classes, less the drag engine's.
        const own = [...this._element.nativeElement.classList].filter(
            name => !name.startsWith('dub-')
        );
        host.className = [...own, DRAG_PREVIEW_CLASS].join(' ');
        // Out of the flow, where `width: 100%` would measure the viewport.
        host.style.width = `${rect.width}px`;

        if (!native) {
            host.appendChild(clone);
            return host;
        }

        const group = document.createElement('colgroup');
        for (const cell of Array.from(source.children)) {
            const col = document.createElement('col');
            col.style.width = `${cell.getBoundingClientRect().width}px`;
            group.appendChild(col);
        }
        const body = document.createElement('tbody');
        body.appendChild(clone);
        host.append(group, body);
        // Honours the colgroup rather than re-fitting to the content.
        host.style.tableLayout = 'fixed';
        return host;
    }

    /** Holds the row's slot while it travels. Not a `--body` row, so no rows shift. */
    private _buildPlaceholder(source: HTMLElement): HTMLElement {
        const clone = cloneForDrag(source);
        clone.classList.remove('duc-table__row--body');
        clone.classList.add(DRAG_PLACEHOLDER_CLASS);
        clone.removeAttribute('aria-rowindex');
        clone.setAttribute('aria-hidden', 'true');
        return clone;
    }
}

/** Button that drags a row. A disabled one holds its row still. */
@Directive({
    selector: '[tableRowDragHandle]',
    host: {
        class: 'duc-table__drag-handle',
        '(keydown)': '_onKeydown($event)'
    }
})
export class TableRowDragHandle {
    private readonly _element = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly _reorder = inject(DURUSU_ROW_REORDER, { optional: true });

    constructor() {
        if (!this._reorder) throw handleOutsideReorderError();
        this._reorder.addHandle(this._element.nativeElement);
        inject(DestroyRef).onDestroy(() =>
            this._reorder?.removeHandle(this._element.nativeElement)
        );
    }

    protected _onKeydown(event: KeyboardEvent): void {
        if (this._reorder?.handleKey(event, this._element.nativeElement)) {
            // Space would scroll the page and Enter would submit a form.
            event.preventDefault();
        }
    }
}

/** Whether a handle is turned off, as a control or as a widget. */
function isDisabled(handle: HTMLElement): boolean {
    return (
        (handle as Partial<HTMLButtonElement>).disabled === true ||
        handle.getAttribute('aria-disabled') === 'true'
    );
}

/** Whether two lists are equal. */
function same<V>(left: readonly V[], right: readonly V[]): boolean {
    return left.length === right.length && left.every((value, index) => value === right[index]);
}
