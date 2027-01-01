import { isHeldPress } from '@durusu/base/a11y';
import { Listeners } from '@durusu/base/utils';
import { DragRef } from './drag-ref';
import { DropContainerRef, DropEvent, DropTarget, DropZone } from './drop-container-ref';

/** Event emitted when a keyboard drag picks an item up or moves it. */
export interface KeyboardDragState {
    /** The item being moved. */
    item: DragRef;
    /** The container it is being moved in. */
    container: DropContainerRef;
    /** Where it would land if it were dropped now. */
    target: DropTarget;
}

/** Object that can be used to configure a `KeyboardDrag`. */
export interface KeyboardDragConfig {
    /** Announces what has happened, for example through a live region. */
    announce?: ((message: string) => void) | undefined;
    /** Messages to announce in place of the defaults, for example to translate them. */
    messages?: Partial<KeyboardDragMessages> | undefined;
}

/** The messages a keyboard drag announces. */
export interface KeyboardDragMessages {
    /** The message announced when an item is picked up. */
    grabbed: (item: DragRef, index: number, count: number) => string;
    /** The message announced when an item moves. */
    moved: (item: DragRef, index: number, count: number, zone: DropZone) => string;
    /** The message announced when an item is dropped. */
    dropped: (item: DragRef, index: number, count: number) => string;
    /** The message announced when a move is abandoned. */
    cancelled: (item: DragRef) => string;
}

const DEFAULT_MESSAGES: KeyboardDragMessages = {
    grabbed: (_item, index, count) => `Grabbed. Item ${index + 1} of ${count}.`,
    moved: (_item, index, count, zone) =>
        zone === 'into'
            ? `Into item ${index + 1} of ${count}.`
            : `Position ${index + 1} of ${count}.`,
    dropped: (_item, index, count) => `Dropped at position ${index + 1} of ${count}.`,
    cancelled: () => 'Cancelled. Returned to the original position.'
};

/** The keyboard side of a drag. */
export class KeyboardDrag {
    /** Emits when an item is picked up, and each time it moves. */
    readonly changed = new Listeners<KeyboardDragState>();
    /** Emits when an item picked up with the keyboard is dropped. */
    readonly dropped = new Listeners<DropEvent>();

    private _item: DragRef | null = null;
    private _container: DropContainerRef | null = null;
    private _startIndex = 0;
    private _target: DropTarget = { index: 0, zone: 'before' };
    /** The index the item would land at, which is what a step moves. */
    private _landing = 0;
    private _stopDropped: (() => void) | undefined;

    constructor(private readonly _config: KeyboardDragConfig = {}) {}

    /** Whether an item is picked up. */
    get isDragging(): boolean {
        return this._item !== null;
    }

    /** Where a drop would land now, or null when no item is picked up. */
    get target(): DropTarget | null {
        return this._item ? { ...this._target } : null;
    }

    /** Handles a key pressed while an item has focus. */
    handleKey(event: KeyboardEvent, item: DragRef): boolean {
        const container = item.container;
        if (!container) return false;

        // Held down, it would pick up and drop in turn.
        if (isHeldPress(event)) return true;

        if (!this.isDragging) {
            if (event.key === ' ' || event.key === 'Enter') {
                this.grab(item, container);
                return true;
            }
            return false;
        }

        if (this._item !== item) return false;

        switch (event.key) {
            case ' ':
            case 'Enter':
                this.drop();
                return true;
            case 'Escape':
                this.cancel();
                return true;
            case 'ArrowUp':
            case 'ArrowDown':
                return this._step(event.key === 'ArrowDown' ? 1 : -1, event.key);
            case 'ArrowLeft':
            case 'ArrowRight': {
                // In a right to left layout, the left arrow moves forward.
                const forward = container.isRightToLeft() ? 'ArrowLeft' : 'ArrowRight';
                return this._step(event.key === forward ? 1 : -1, event.key);
            }
            case 'Home':
                return this._moveToLanding(0, 1);
            case 'End':
                return this._moveToLanding(Math.max(container.items.length - 1, 0), -1);
            default:
                return false;
        }
    }

    /** Picks an item up. */
    grab(item: DragRef, container: DropContainerRef | null = item.container): void {
        if (this.isDragging || !container || item.disabled) return;
        this._item = item;
        this._container = container;
        this._startIndex = container.items.indexOf(item);
        this._landing = Math.max(this._startIndex, 0);
        this._target = { index: this._landing, zone: 'before' };
        this._stopDropped = container.dropped.listen(event => this.dropped.emit(event));
        this._say(this._messages().grabbed(item, this._landing, container.items.length));
        this.changed.emit({ item, container, target: this._target });
    }

    /** Drops the item where it would land now. */
    drop(): void {
        const item = this._item;
        const container = this._container;
        if (!item || !container) return;
        this._say(this._messages().dropped(item, this._landing, container.items.length));
        this._finish(container, item, 'drop');
    }

    /** Abandons the move, leaving the item where it started. */
    cancel(): void {
        const item = this._item;
        const container = this._container;
        if (!item || !container) return;
        this._say(this._messages().cancelled(item));
        this._finish(container, item, 'cancel');
    }

    /** Stops every listener, and lets go of any item picked up without dropping it. */
    destroy(): void {
        this._stopDropped?.();
        this._item = null;
        this._container = null;
        this.changed.clear();
        this.dropped.clear();
    }

    /** Ends the move, and drops the item through the container unless it was cancelled. */
    private _finish(container: DropContainerRef, item: DragRef, reason: 'drop' | 'cancel'): void {
        const target =
            reason === 'cancel'
                ? { index: this._startIndex, zone: 'before' as const }
                : this._target;
        this._item = null;
        this._container = null;
        this._stopDropped?.();
        this._stopDropped = undefined;
        if (reason === 'drop') container.dropAt(item, target, this._startIndex);
        else container.dropAt(item, target, this._startIndex, 'cancel');
    }

    /** Moves the item one step, for an arrow key. */
    private _step(direction: -1 | 1, key: string): boolean {
        const container = this._container;
        if (!container) return false;
        const vertical = container.orientation === 'vertical';
        const alongAxis = vertical
            ? key === 'ArrowUp' || key === 'ArrowDown'
            : key === 'ArrowLeft' || key === 'ArrowRight';
        if (!alongAxis) {
            // Arrows across the axis belong to the page, except in a tree, where they nest.
            if (container.mode !== 'bands') return false;
            return this._moveTo({
                index: this._target.index,
                zone: direction === 1 ? 'into' : 'before'
            });
        }
        // A tree steps through each row's bands.
        return container.mode === 'bands'
            ? this._moveTo(this._nextBand(container, direction))
            : this._moveToLanding(this._landing + direction, direction);
    }

    /** Gets the next band of the current row, or the first band of the next row. */
    private _nextBand(container: DropContainerRef, direction: -1 | 1): DropTarget {
        const last = Math.max(container.items.length - 1, 0);
        const order: DropZone[] = ['before', 'into', 'after'];
        const firstZone = order[0] ?? 'before';
        const lastZone = order[order.length - 1] ?? 'after';
        const next = order.indexOf(this._target.zone) + direction;

        const withinRow = order[next];
        if (withinRow) return { index: this._target.index, zone: withinRow };

        const index = this._target.index + direction;
        if (index < 0) return { index: 0, zone: firstZone };
        if (index > last) return { index: last, zone: lastZone };
        return { index, zone: direction === 1 ? firstZone : lastZone };
    }

    /**
     * Moves the item to land at an index,
     * or at the nearest index past it that `canSort` allows.
     */
    private _moveToLanding(landing: number, direction: -1 | 1): boolean {
        const item = this._item;
        const container = this._container;
        if (!item || !container) return false;
        const last = Math.max(container.items.length - 1, 0);

        for (let index = landing; index >= 0 && index <= last; index += direction) {
            const target = this._targetFor(index);
            if (!container.allowsRest(item, target, this._startIndex)) continue;
            if (index === this._landing) return true;
            this._landing = index;
            return this._moveTo(target);
        }
        // Nothing in that direction is allowed.
        return true;
    }

    /** Gets the target that lands the item at an index. */
    private _targetFor(landing: number): DropTarget {
        return landing > this._startIndex
            ? { index: landing, zone: 'after' }
            : { index: landing, zone: 'before' };
    }

    /** Moves the item to a target, and announces it. */
    private _moveTo(target: DropTarget): boolean {
        const item = this._item;
        const container = this._container;
        if (!item || !container) return false;
        if (target.index === this._target.index && target.zone === this._target.zone) return true;
        this._target = target;
        this._landing = container.landingIndexOf(target, this._startIndex);
        this._say(this._messages().moved(item, this._landing, container.items.length, target.zone));
        this.changed.emit({ item, container, target });
        return true;
    }

    /** Gets the messages, with the configured ones in place of the defaults. */
    private _messages(): KeyboardDragMessages {
        return { ...DEFAULT_MESSAGES, ...this._config.messages };
    }

    /** Announces a message, when the config has an `announce`. */
    private _say(message: string): void {
        this._config.announce?.(message);
    }
}
