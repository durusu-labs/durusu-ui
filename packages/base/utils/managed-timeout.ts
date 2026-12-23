import { DestroyRef } from '@angular/core';

/** A timeout that can be rescheduled and cancelled, with at most one callback pending. */
export class ManagedTimeout {
    /** ID of the pending timer, or `null` when no callback is pending. */
    private _id: ReturnType<typeof setTimeout> | null = null;

    /** Creates a timeout with no callback pending. */
    constructor(destroyRef?: DestroyRef) {
        destroyRef?.onDestroy(() => this.cancel());
    }

    /** Whether a callback is waiting to run. */
    get pending(): boolean {
        return this._id !== null;
    }

    /** Schedules a callback, cancelling the one already pending. */
    schedule(callback: () => void, delay = 0): void {
        this.cancel();

        this._id = setTimeout(() => {
            // We clear the ID before calling back, so that the callback can schedule another.
            this._id = null;
            callback();
        }, delay);
    }

    /** Cancels the pending callback, if there is one. */
    cancel(): void {
        if (this._id === null) {
            return;
        }

        clearTimeout(this._id);
        this._id = null;
    }
}
