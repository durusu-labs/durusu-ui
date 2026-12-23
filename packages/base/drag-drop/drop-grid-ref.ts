import { getDirection } from '@durusu/base/bidi';
import { scrollableAncestor } from '@durusu/base/scrolling';
import { cancelFrame, clamp, Listeners, requestFrame } from '@durusu/base/utils';
import { AutoScroller } from './auto-scroll';
import { clientBoxOf } from './client-box';
import { DragEndReason, DragPoint } from './drag-gesture';
import { DragRef } from './drag-ref';

/** A cell of a grid, counted from 0 at the start column and the top row. */
export interface GridCell {
    /** The column, counted from the start edge, the left in a left to right layout. */
    column: number;
    /** The row, counted from the top. */
    row: number;
}

/** How many cells an item covers. */
export interface GridSpan {
    /** The number of columns. */
    columns: number;
    /** The number of rows. */
    rows: number;
}

/** Possible ways a grid reads which cell a drag aims at. */
export type GridAnchor = 'auto' | 'start' | 'pointer';

/** Where a drag would land in a grid. */
export interface GridDropTarget {
    /** The grid the drag is over. */
    grid: DropGridRef;
    /** The cell the item's start would land in. */
    cell: GridCell;
    /** Whether the grid takes the item there, as `canDrop` decides. */
    allowed: boolean;
}

/** Event emitted when the place a drag would land in a grid changes. */
export interface GridHoverEvent {
    /** The item being dragged. */
    item: DragRef;
    /** Where it would land, or null once the drag leaves the grid or ends. */
    target: GridDropTarget | null;
}

/** Event emitted when an item is dropped in a grid. */
export interface GridDropEvent {
    /** The item that was dropped. */
    item: DragRef;
    /** The grid it was dropped in. */
    grid: DropGridRef;
    /** The cell its start landed in. */
    cell: GridCell;
    /** The grid the drag started from. */
    previousGrid: DropGridRef;
    /** The cell it started in, or null when it came from outside the grid's element. */
    previousCell: GridCell | null;
    /** Whether the drop came from the pointer or the keyboard. */
    source: 'pointer' | 'keyboard';
}

/** Object that can be used to configure a `DropGridRef`. */
export interface DropGridConfig {
    /** The number of columns. Defaults to 1. */
    columns?: number | undefined;
    /** The number of rows. Defaults to 1. */
    rows?: number | undefined;
    /** How many cells an item covers here. Defaults to one cell. */
    span?: ((item: DragRef, grid: DropGridRef) => GridSpan) | undefined;
    /** Whether an item may land with its start in a cell. */
    canDrop?: ((cell: GridCell, item: DragRef, grid: DropGridRef) => boolean) | undefined;
    /**
     * How the aimed cell is read. 
     * `start` places the item's start edge, as it was grabbed, in the nearest cell; 
     * `pointer` takes the cell under the pointer; 
     * `auto`, the default, uses `start` for items inside the grid's element and
     * `pointer` for items dragged in from elsewhere.
     */
    anchor?: GridAnchor | undefined;
    /** Whether the grid, or the element around it that scrolls, scrolls near an edge. */
    autoScroll?: boolean | undefined;
    /** Data to hand back in events. */
    data?: unknown;
}

/** Class of every grid. */
export const DROP_GRID_CLASS = 'dub-drop-grid';
/** Class of a grid while a drag is over it. */
export const DROP_GRID_RECEIVING_CLASS = 'dub-drop-grid--receiving';

/** What a grid remembers about the drag it started. */
interface GridSession {
    item: DragRef;
    /** The pointer's distance from the root's top and start edges when it was grabbed. */
    grab: { top: number; start: number };
    previousCell: GridCell | null;
    target: GridDropTarget | null;
    point: DragPoint;
    stopScroll: () => void;
}

/**
 * A drop target laid out as equal columns and rows, such as a calendar's days and time slots or a
 * timeline's people and hours. Items are not sorted: a drop says which cell the item's start lands
 * in, and the app moves its data there.
 */
export class DropGridRef {
    /** Emits when the place a drag would land in this grid changes, and null when it leaves. */
    readonly hovered = new Listeners<GridHoverEvent>();
    /** Emits when an item is dropped in this grid. */
    readonly dropped = new Listeners<GridDropEvent>();

    /** Grids an item from this one may be dropped in, besides this one. */
    connectedTo: DropGridRef[] = [];

    /** Data to hand back in events. */
    data: unknown;

    private readonly _detachers = new Map<DragRef, () => void>();
    private _session: GridSession | null = null;
    /** The grid the session's item is over, which may be another grid. */
    private _over: DropGridRef | null = null;
    private readonly _scroller: AutoScroller;

    constructor(
        /** The element whose box is divided into cells. */
        readonly element: HTMLElement,
        private _config: DropGridConfig = {}
    ) {
        this.data = _config.data;
        element.classList.add(DROP_GRID_CLASS);
        const view = element.ownerDocument.defaultView;
        this._scroller = new AutoScroller({
            schedule: callback => requestFrame(view, callback),
            cancel: handle => cancelFrame(view, handle)
        });
    }

    /** The number of columns. */
    get columns(): number {
        return wholeCount(this._config.columns);
    }

    /** The number of rows. */
    get rows(): number {
        return wholeCount(this._config.rows);
    }

    /** Whether a drag is over this grid. */
    get isReceiving(): boolean {
        return this.element.classList.contains(DROP_GRID_RECEIVING_CLASS);
    }

    /** Changes some of the options. */
    withConfig(config: DropGridConfig): this {
        this._config = { ...this._config, ...config };
        if ('data' in config) this.data = config.data;
        return this;
    }

    /** Whether the columns run right to left. */
    isRightToLeft(): boolean {
        return getDirection(this.element) === 'rtl';
    }

    /** The size of one cell, in pixels. */
    cellSize(): { width: number; height: number } {
        const rect = clientBoxOf(this.element);
        return { width: rect.width / this.columns, height: rect.height / this.rows };
    }

    /** How many cells an item covers in this grid. */
    spanOf(item: DragRef): GridSpan {
        const span = this._config.span?.(item, this) ?? { columns: 1, rows: 1 };
        return {
            columns: clamp(Math.round(span.columns) || 1, 1, this.columns),
            rows: clamp(Math.round(span.rows) || 1, 1, this.rows)
        };
    }

    /** Whether an item may land with its start in a cell. */
    allows(cell: GridCell, item: DragRef): boolean {
        return this._config.canDrop?.(cell, item, this) ?? true;
    }

    /** Whether a point is inside the grid's box. */
    contains(point: DragPoint): boolean {
        const rect = clientBoxOf(this.element);
        return (
            point.x >= rect.left &&
            point.x <= rect.right &&
            point.y >= rect.top &&
            point.y <= rect.bottom
        );
    }

    /** Gets the cell under a point, held inside the grid, or null when the grid has no size. */
    cellAt(point: DragPoint): GridCell | null {
        const rect = clientBoxOf(this.element);
        if (rect.width <= 0 || rect.height <= 0) return null;
        const across = this.isRightToLeft() ? rect.right - point.x : point.x - rect.left;
        // Multiplied before it is divided: a point on the line between two cells then reads as
        // the cell that starts there, where the other order can fall a hair short of it.
        return {
            column: clamp(Math.floor((across * this.columns) / rect.width), 0, this.columns - 1),
            row: clamp(
                Math.floor(((point.y - rect.top) * this.rows) / rect.height),
                0,
                this.rows - 1
            )
        };
    }

    /** Gets the box, in client coordinates, of a cell and the cells an item spans from it. */
    cellRect(cell: GridCell, span: GridSpan = { columns: 1, rows: 1 }): DOMRect {
        const rect = clientBoxOf(this.element);
        const width = rect.width / this.columns;
        const height = rect.height / this.rows;
        const left = this.isRightToLeft()
            ? rect.right - (cell.column + span.columns) * width
            : rect.left + cell.column * width;
        const top = rect.top + cell.row * height;
        const box = {
            x: left,
            y: top,
            left,
            top,
            width: width * span.columns,
            height: height * span.rows
        };
        return {
            ...box,
            right: left + box.width,
            bottom: top + box.height,
            toJSON: () => box
        } as DOMRect;
    }

    /** Holds a cell where an item's whole span fits inside the grid. */
    fit(cell: GridCell, item: DragRef): GridCell {
        const span = this.spanOf(item);
        return {
            column: clamp(cell.column, 0, this.columns - span.columns),
            row: clamp(cell.row, 0, this.rows - span.rows)
        };
    }

    /**
     * Makes an item draggable into this grid and the grids it is connected to, and returns a
     * function that stops. The item should be created with `floating: true`, so that a preview
     * follows the pointer.
     */
    attach(item: DragRef): () => void {
        this._detachers.get(item)?.();
        const stops = [
            item.started.listen(event => this._start(item, event.point)),
            item.moved.listen(event => this._move(item, event.point)),
            item.released.listen(event => this._end(item, event.point, event.reason))
        ];
        const detach = () => {
            for (const stop of stops) stop();
            if (this._session?.item === item) this._finishSession();
            this._detachers.delete(item);
        };
        this._detachers.set(item, detach);
        return detach;
    }

    /**
     * Shows where an item would land, for a keyboard drag, and emits `hovered`.
     * @docs-private
     */
    show(item: DragRef, cell: GridCell | null): GridDropTarget | null {
        if (!cell) {
            this.element.classList.remove(DROP_GRID_RECEIVING_CLASS);
            this.hovered.emit({ item, target: null });
            return null;
        }
        const fitted = this.fit(cell, item);
        const target = { grid: this, cell: fitted, allowed: this.allows(fitted, item) };
        this.element.classList.add(DROP_GRID_RECEIVING_CLASS);
        this.hovered.emit({ item, target });
        return target;
    }

    /**
     * Drops an item in a cell, as a pointer or keyboard drop does, when the grid allows it there.
     * Returns whether it was dropped.
     * @docs-private
     */
    drop(
        item: DragRef,
        cell: GridCell,
        from: { grid: DropGridRef; cell: GridCell | null },
        source: 'pointer' | 'keyboard'
    ): boolean {
        const fitted = this.fit(cell, item);
        if (!this.allows(fitted, item)) return false;
        this.dropped.emit({
            item,
            grid: this,
            cell: fitted,
            previousGrid: from.grid,
            previousCell: from.cell,
            source
        });
        return true;
    }

    /** Gets the cell an item inside this grid's element starts in, from its box. */
    cellOf(item: DragRef): GridCell | null {
        if (!this.element.contains(item.rootElement)) return null;
        const rect = item.rootElement.getBoundingClientRect();
        const size = this.cellSize();
        const start = this.isRightToLeft()
            ? rect.right - size.width / 2
            : rect.left + size.width / 2;
        const cell = this.cellAt({ x: start, y: rect.top + size.height / 2 });
        return cell && this.fit(cell, item);
    }

    /** Stops every listener and any drag under way. */
    destroy(): void {
        for (const detach of [...this._detachers.values()]) detach();
        this._scroller.stop();
        this.element.classList.remove(DROP_GRID_CLASS, DROP_GRID_RECEIVING_CLASS);
        this.hovered.clear();
        this.dropped.clear();
    }

    /** Starts following a drag of one of this grid's items. */
    private _start(item: DragRef, point: DragPoint): void {
        const origin = item.origin;
        const rect = item.rootRect ?? item.rootElement.getBoundingClientRect();
        const rtl = this.isRightToLeft();
        const onScroll = () => {
            const session = this._session;
            if (session) this._aim(session, session.point);
        };
        const doc = this.element.ownerDocument;
        doc.addEventListener('scroll', onScroll, true);
        this._session = {
            item,
            grab: {
                top: origin.y - rect.top,
                start: rtl ? rect.right - origin.x : origin.x - rect.left
            },
            previousCell: this.cellOf(item),
            target: null,
            point,
            stopScroll: () => doc.removeEventListener('scroll', onScroll, true)
        };
        this._aim(this._session, point);
    }

    /** Follows a pointer move. */
    private _move(item: DragRef, point: DragPoint): void {
        const session = this._session;
        if (!session || session.item !== item) return;
        session.point = point;
        this._aim(session, point);
    }

    /** Drops the item where it was aimed, or lets it go. */
    private _end(item: DragRef, point: DragPoint, reason: DragEndReason): void {
        const session = this._session;
        if (!session || session.item !== item) return;
        if (reason === 'drop') {
            session.point = point;
            this._aim(session, point);
        }
        const target = session.target;
        this._finishSession();
        if (reason === 'drop' && target?.allowed) {
            target.grid.drop(
                item,
                target.cell,
                { grid: this, cell: session.previousCell },
                'pointer'
            );
        }
    }

    /** Clears the session, the receiving grid and the scroll. */
    private _finishSession(): void {
        const session = this._session;
        if (!session) return;
        session.stopScroll();
        this._session = null;
        const over = this._over;
        this._over = null;
        over?._scroller.stop();
        over?.show(session.item, null);
    }

    /** Works out which grid and cell a point aims at, and tells the grids that changed. */
    private _aim(session: GridSession, point: DragPoint): void {
        const grid = this._gridAt(point);
        const previous = this._over;
        if (previous && previous !== grid) {
            previous._scroller.stop();
            previous.show(session.item, null);
        }
        this._over = grid;
        if (!grid) {
            session.target = null;
            return;
        }

        const aimed = grid._aimedCell(session, point);
        const current = session.target;
        if (
            !current ||
            current.grid !== grid ||
            current.cell.column !== aimed.column ||
            current.cell.row !== aimed.row
        ) {
            session.target = grid.show(session.item, aimed);
        }
        if (grid._config.autoScroll !== false) {
            grid._scroller.update(scrollableAncestor(grid.element, { includeSelf: true }), point);
        }
    }

    /** Gets the cell a drag aims at in this grid. */
    private _aimedCell(session: GridSession, point: DragPoint): GridCell {
        const anchor = this._config.anchor ?? 'auto';
        const fromStart =
            anchor === 'start' ||
            (anchor === 'auto' && this.element.contains(session.item.rootElement));
        if (!fromStart) {
            return this.fit(this.cellAt(point) ?? { column: 0, row: 0 }, session.item);
        }
        // The item's start edge follows the pointer as it was grabbed, and lands in the nearest cell.
        const size = this.cellSize();
        const rtl = this.isRightToLeft();
        const start = rtl ? point.x + session.grab.start : point.x - session.grab.start;
        const probe = {
            x: rtl ? start - size.width / 2 : start + size.width / 2,
            y: point.y - session.grab.top + size.height / 2
        };
        return this.fit(this.cellAt(probe) ?? { column: 0, row: 0 }, session.item);
    }

    /** Gets the grid under a point among this one and those it is connected to. */
    private _gridAt(point: DragPoint): DropGridRef | null {
        const candidates = [this, ...this.connectedTo].filter(grid => grid.contains(point));
        // Grids inside other grids overlap, and the one aimed at is the innermost.
        candidates.sort((first, second) => depth(second.element) - depth(first.element));
        return candidates[0] ?? null;
    }
}

/** Gets a number of columns or rows as a whole number of one or more. */
function wholeCount(value: number | undefined): number {
    const count = Math.floor(value ?? 1);
    return Number.isFinite(count) ? Math.max(1, count) : 1;
}

/** Counts an element's ancestors, so that grids can be ordered innermost first. */
function depth(element: HTMLElement): number {
    let count = 0;
    let current: HTMLElement | null = element.parentElement;
    while (current) {
        count++;
        current = current.parentElement;
    }
    return count;
}
