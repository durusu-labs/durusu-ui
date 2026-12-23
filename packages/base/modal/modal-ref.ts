import { inject, InjectionToken, Provider, signal, Signal } from '@angular/core';

/**
 * Possible phases of a modal, `opening` until it shows, then `open`, 
 * `closing`, and `closed` once it has left.
 */
export type ModalState = 'opening' | 'open' | 'closing' | 'closed';

/**
 * Possible ways of saying whether Escape or a backdrop click may close the modal, 
 * as a value or a function that decides.
 */
export type ModalCanDismiss = boolean | (() => boolean | Promise<boolean>);

/** Injection token that provides the `data` a modal was opened with, to its content. */
const MODAL_DATA = new InjectionToken<unknown>('ModalData');

/**
 * Provides the data a modal was opened with, to its content.
 * @docs-private
 */
export function provideModalData(data: unknown): Provider {
    return { provide: MODAL_DATA, useValue: data };
}

/** Gets the data the modal was opened with, from inside its content. */
export function injectModalData<Data = unknown>(): Data {
    return inject(MODAL_DATA) as Data;
}

/**
 * The context a template opened in a modal renders with, 
 * the data as `$implicit` and the open modal under the key its surface names after itself, 
 * as `drawerRef` or `dialogRef`.
 */
export type ModalContext<Data = unknown, Result = unknown, RefKey extends string = string> = {
    /** The data the modal was opened with. */
    $implicit: Data;
} & Record<RefKey, ModalRef<Result>>;

/** An open modal, which `open()` returns and its content can inject. */
export class ModalRef<Result = unknown> {
    /** The result the modal closes with. */
    private _result: Result | undefined;
    private _closing = false;
    /** Whether a dismissal guard is deciding. Further attempts wait for its answer. */
    private _asking = false;
    // Set by the promises' executors, which run as the ref is built.
    private _resolveClosed: ((result: Result | undefined) => void) | null = null;
    private _resolveOpened: (() => void) | null = null;
    private readonly _state = signal<ModalState>('opening');
    /**
     * Called when a dismissal is refused at once, so that the surface can show it.
     * @docs-private
     */
    _onRefused: (() => void) | null = null;

    /** The modal's phase. */
    readonly state: Signal<ModalState> = this._state.asReadonly();

    /** Resolves once the entrance has finished, for work that needs the final layout. */
    readonly opened = new Promise<void>(resolve => (this._resolveOpened = resolve));

    /** Resolves with the result once the modal has left. */
    readonly closed = new Promise<Result | undefined>(resolve => (this._resolveClosed = resolve));

    /**
     * Created by `ModalService`.
     * @docs-private
     */
    constructor(
        /** ID of the modal element. */
        readonly id: string,
        /** Whether Escape or a backdrop click may close the modal. The content may change it. */
        public canDismiss: ModalCanDismiss,
        private readonly _startClose: () => void
    ) {}

    /** Closes the modal with an optional result. Calls after the first are ignored. */
    close(result?: Result): void {
        if (this._closing) return;
        this._closing = true;
        this._result = result;
        this._state.set('closing');
        this._startClose();
    }

    /** Closes the modal with no result, if `canDismiss` allows. */
    dismiss(): void {
        if (this._closing || this._asking) return;
        const answer = typeof this.canDismiss === 'function' ? this.canDismiss() : this.canDismiss;
        // Anything but `true` or a promise keeps the modal open, 
        // as with a guard that forgets to return.
        if (typeof (answer as Partial<PromiseLike<boolean>> | null)?.then !== 'function') {
            if (answer === true) this.close();
            else this._onRefused?.();
            return;
        }
        this._asking = true;
        // A guard that fails keeps the modal open, since losing the user's work is worse.
        (answer as PromiseLike<boolean>).then(
            allowed => {
                this._asking = false;
                if (allowed) this.close();
            },
            () => (this._asking = false)
        );
    }

    /**
     * Marks the modal open, as its entrance starts.
     * @docs-private
     */
    _entered(): void {
        if (!this._closing) this._state.set('open');
    }

    /**
     * Resolves `opened`, as the entrance finishes.
     * @docs-private
     */
    _settled(): void {
        if (!this._closing) this._resolveOpened?.();
    }

    /**
     * Marks the modal closed, after `close()` or disposal, and resolves `closed`.
     * @docs-private
     */
    _closed(): void {
        this._closing = true;
        this._state.set('closed');
        this._resolveClosed?.(this._result);
    }
}
