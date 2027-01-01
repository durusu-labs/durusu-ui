import { isHeldPress } from '@durusu/base/a11y';
import { Listeners } from '@durusu/base/utils';
import { DragRef } from './drag-ref';
import { DropGridRef, GridCell, GridDropTarget } from './drop-grid-ref';

/** Object that can be used to configure a `GridKeyboardDrag`. */
export interface GridKeyboardDragConfig {
    /** Announces what has happened, for example through a live region. */
    announce?: ((message: string) => void) | undefined;
    /** Describes a cell in words, such as "Tuesday, 10:30". Defaults to its column and row. */
    describe?: ((cell: GridCell, grid: DropGridRef, item: DragRef) => string) | undefined;
    /** How many rows Page Up and Page Down move. Defaults to 4. */
    pageRows?: number | undefined;
    /** Messages to announce in place of the defaults, for example to translate them. */
    messages?: Partial<GridKeyboardDragMessages> | undefined;
}

/** The messages a grid keyboard drag announces. Each is given the cell, already described. */
export interface GridKeyboardDragMessages {
    /** The message announced when an item is picked up. */
    grabbed: (place: string) => string;
    /** The message announced when an item moves to a cell the grid takes it in. */
    moved: (place: string) => string;
    /** The message announced when an item moves to a cell the grid refuses. */
    blocked: (place: string) => string;
    /** The message announced when an item is dropped. */
    dropped: (place: string) => string;
    /** The message announced when a drop on a refused cell is turned down. */
    refused: (place: string) => string;
    /** The message announced when a move is abandoned. */
    cancelled: (place: string) => string;
}

const DEFAULT_MESSAGES: GridKeyboardDragMessages = {
    grabbed: place =>
        `Grabbed. ${place}. Use the arrow keys to move, Space to drop, Escape to cancel.`,
    moved: place => place,
    blocked: place => `${place}. Can't drop here.`,
    dropped: place => `Dropped. ${place}.`,
    refused: place => `Can't drop at ${place}.`,
    cancelled: place => `Cancelled. Back at ${place}.`
};

const DEFAULT_PAGE_ROWS = 4;

/** Event emitted when a grid keyboard drag picks an item up, moves it, or lets it go. */
export interface GridKeyboardDragState {
    /** The item being moved. */
    item: DragRef;
    /** Where it would land, or null once it is let go. */
    target: GridDropTarget | null;
}

/**
 * The keyboard side of dragging in a `DropGridRef`:
 * the item is picked up, moved a cell at a time and dropped,
 * and the grid emits the same `hovered` and `dropped` events as for the pointer.
 */
export class GridKeyboardDrag {
    /** Emits when an item is picked up, each time it moves, and with null when it is let go. */
    readonly changed = new Listeners<GridKeyboardDragState>();

    private _item: DragRef | null = null;
    private _grid: DropGridRef | null = null;
    private _start: GridCell = { column: 0, row: 0 };
    private _startGrid: DropGridRef | null = null;
    private _cell: GridCell = { column: 0, row: 0 };

    constructor(private readonly _config: GridKeyboardDragConfig = {}) {}

    /** Whether an item is picked up. */
    get isDragging(): boolean {
        return this._item !== null;
    }

    /** The item picked up, if any. */
    get item(): DragRef | null {
        return this._item;
    }

    /** The cell the item would land in now, or null when nothing is picked up. */
    get cell(): GridCell | null {
        return this._item ? { ...this._cell } : null;
    }

    /**
     * Handles a key pressed while an item has focus, and returns whether it was used,
     * so that the caller can prevent its default.
     * Space or Enter picks the item up from `cell` in `grid`.
     */
    handleKey(event: KeyboardEvent, item: DragRef, grid: DropGridRef, cell: GridCell): boolean {
        // Held down, it would pick up and drop in turn.
        if (isHeldPress(event)) return true;
        if (!this._item) {
            if (event.key !== ' ' && event.key !== 'Enter') return false;
            this.grab(item, grid, cell);
            return true;
        }
        if (this._item !== item) return false;
        const target = this._grid;
        if (!target) return false;

        const rtl = target.isRightToLeft();
        switch (event.key) {
            case ' ':
            case 'Enter':
                this.drop();
                return true;
            case 'Escape':
                this.cancel();
                return true;
            case 'Tab':
                // Focus leaving the item would leave it hanging, so the move is abandoned.
                this.cancel();
                return false;
            case 'ArrowUp':
                return this._moveBy(0, -1);
            case 'ArrowDown':
                return this._moveBy(0, 1);
            case 'ArrowLeft':
                return this._moveBy(rtl ? 1 : -1, 0);
            case 'ArrowRight':
                return this._moveBy(rtl ? -1 : 1, 0);
            case 'PageUp':
                return this._moveBy(0, -this._pageRows());
            case 'PageDown':
                return this._moveBy(0, this._pageRows());
            case 'Home':
                return this.moveTo({ column: 0, row: this._cell.row });
            case 'End':
                return this.moveTo({ column: target.columns - 1, row: this._cell.row });
            default:
                return false;
        }
    }

    /** Picks an item up in a grid, starting at a cell. It may come from outside the grid. */
    grab(item: DragRef, grid: DropGridRef, cell: GridCell): void {
        if (this._item || item.disabled) return;
        this._item = item;
        this._grid = grid;
        this._startGrid = grid;
        this._start = grid.fit(cell, item);
        this._cell = { ...this._start };
        const target = grid.show(item, this._cell);
        this._say(this._messages().grabbed(this._describe(this._cell)));
        this.changed.emit({ item, target });
    }

    /** Moves the item so that its start is in a cell, held inside the grid. */
    moveTo(cell: GridCell): boolean {
        const item = this._item;
        const grid = this._grid;
        if (!item || !grid) return false;
        const fitted = grid.fit(cell, item);
        if (fitted.column === this._cell.column && fitted.row === this._cell.row) return true;
        this._cell = fitted;
        const target = grid.show(item, fitted);
        const place = this._describe(fitted);
        const messages = this._messages();
        this._say(target?.allowed === false ? messages.blocked(place) : messages.moved(place));
        this.changed.emit({ item, target });
        return true;
    }

    /** Drops the item where it is, if the grid takes it there. Returns whether it was dropped. */
    drop(): boolean {
        const item = this._item;
        const grid = this._grid;
        const startGrid = this._startGrid;
        if (!item || !grid || !startGrid) return false;
        const place = this._describe(this._cell);
        if (!grid.allows(this._cell, item)) {
            this._say(this._messages().refused(place));
            return false;
        }
        const cell = this._cell;
        const from = { grid: startGrid, cell: startGrid.cellOf(item) };
        this._release();
        this._say(this._messages().dropped(place));
        grid.drop(item, cell, from, 'keyboard');
        return true;
    }

    /** Abandons the move, leaving the item where it started. */
    cancel(): void {
        if (!this._item) return;
        const place = this._describe(this._start);
        this._release();
        this._say(this._messages().cancelled(place));
    }

    /** Lets go of any item without dropping it, and stops every listener. */
    destroy(): void {
        if (this._item) this._release();
        this.changed.clear();
    }

    private _release(): void {
        const item = this._item;
        const grid = this._grid;
        this._item = null;
        this._grid = null;
        this._startGrid = null;
        if (item && grid) grid.show(item, null);
        if (item) this.changed.emit({ item, target: null });
    }

    private _moveBy(columns: number, rows: number): boolean {
        return this.moveTo({ column: this._cell.column + columns, row: this._cell.row + rows });
    }

    private _pageRows(): number {
        const rows = Math.floor(this._config.pageRows ?? DEFAULT_PAGE_ROWS);
        return Number.isFinite(rows) ? Math.max(1, rows) : DEFAULT_PAGE_ROWS;
    }

    private _describe(cell: GridCell): string {
        const item = this._item;
        const grid = this._grid ?? this._startGrid;
        if (this._config.describe && item && grid) return this._config.describe(cell, grid, item);
        return `Column ${cell.column + 1}, row ${cell.row + 1}`;
    }

    private _messages(): GridKeyboardDragMessages {
        return { ...DEFAULT_MESSAGES, ...this._config.messages };
    }

    private _say(message: string): void {
        this._config.announce?.(message);
    }
}
