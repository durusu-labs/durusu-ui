import { ToastCloseReason, ToastUpdate } from './toast-types';

/** Reference to an open toast. */
export class ToastRef {
    private _resolve: ((reason: ToastCloseReason) => void) | null = null;

    /** Resolves with the reason the toast closed. */
    readonly closed = new Promise<ToastCloseReason>(resolve => (this._resolve = resolve));

    /** @docs-private */
    constructor(
        /** Id of the toast's element. */
        readonly id: string,
        private readonly _close: (reason: ToastCloseReason) => void,
        private readonly _change: (update: ToastUpdate) => void
    ) {}

    /** Closes the toast. */
    dismiss(): void {
        this._close('program');
    }

    /** Updates the toast in place and restarts its timer. */
    update(update: ToastUpdate): void {
        this._change(update);
    }

    /**
     * Resolves `closed`.
     * @docs-private
     */
    _closed(reason: ToastCloseReason): void {
        this._resolve?.(reason);
        this._resolve = null;
    }
}
