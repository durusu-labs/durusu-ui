import { Service } from '@angular/core';

/** Trigger API the coordinator needs. */
export interface CoordinatedPopover {
    /** Closes the popover, leaving focus where it is. */
    close(restoreFocus?: boolean): void;

    /** Whether the trigger is inside the popover `other` has open, at any depth. */
    _isNestedIn(other: CoordinatedPopover): boolean;
}

/**
 * Service that keeps one popover open at a time, except those it is nested in.
 * @docs-private
 */
@Service()
export class PopoverCoordinator {
    /** Triggers whose popovers are open, oldest first. */
    private readonly _open = new Set<CoordinatedPopover>();

    /** Marks `popover` as open, and closes those it is not nested in. */
    claim(popover: CoordinatedPopover): void {
        for (const other of Array.from(this._open)) {
            if (other !== popover && !popover._isNestedIn(other)) other.close(false);
        }
        this._open.add(popover);
    }

    /** Marks `popover` as closed. */
    release(popover: CoordinatedPopover): void {
        this._open.delete(popover);
    }
}
