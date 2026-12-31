import { Signal, WritableSignal } from '@angular/core';
import { AlertColor, AlertLive } from '@durusu/ui/alert';
import { ToastRef } from './toast-ref';
import { ToastAction, ToastCloseReason, ToastPosition } from './toast-types';

/**
 * Content of a toast, resolved against the config.
 * @docs-private
 */
export interface _ToastContent {
    readonly message: string;
    readonly title: string;
    readonly color: AlertColor;
    readonly icon: boolean;
    readonly dismissible: boolean;
    readonly dismissLabel: string;
    readonly action: ToastAction | undefined;
    /** Duration given, or `undefined` for the config's. */
    readonly duration: number | undefined;
    readonly live: AlertLive;
    /** Whether work is in progress, shown with a spinner. */
    readonly busy: boolean;
}

/**
 * State of an open toast.
 * @docs-private
 */
export interface _ToastState {
    readonly id: string;
    readonly ref: ToastRef;
    readonly position: ToastPosition;
    readonly content: WritableSignal<_ToastContent>;
}

/**
 * Layout that a toast reports its size to.
 * @docs-private
 */
export abstract class _ToastLayout {
    /** Records a toast's height. */
    abstract measure(id: string, height: number): void;

    /** Forgets a toast that has gone. */
    abstract forget(id: string): void;
}

/**
 * Toast state shared by the service, the region and the toasts.
 * @docs-private
 */
export abstract class _ToastStore {
    /** Open toasts, oldest first. */
    abstract readonly toasts: Signal<readonly _ToastState[]>;

    /** Positions used so far, kept so a stack's last toast can animate out. */
    abstract readonly positions: Signal<readonly ToastPosition[]>;

    /** Whether toasts show in full rather than as a deck. */
    abstract readonly expanded: Signal<boolean>;

    abstract readonly regionLabel: string;
    abstract readonly hotkey: string | null;

    /** Pauses or resumes a stack's timers while it is being read. */
    abstract hold(position: ToastPosition, held: boolean): void;

    abstract close(id: string, reason: ToastCloseReason): void;
    abstract act(id: string): void;
}
