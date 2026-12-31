import { AlertColor, AlertLive } from '@durusu/ui/alert';

/** Position of a stack of toasts. `start` and `end` follow the text direction. */
export type ToastPosition =
    'top-start' | 'top-center' | 'top-end' | 'bottom-start' | 'bottom-center' | 'bottom-end';

/** Reason that a toast closed. */
export type ToastCloseReason = 'timeout' | 'dismiss' | 'action' | 'program' | 'overflow';

/** Filled button of a toast. */
export interface ToastAction {
    /** Label of the button. */
    label: string;

    /** Called on click, after the toast closes. */
    handler?: () => void;

    /** Whether the toast closes on click. Defaults to `true`. */
    dismissOnClick?: boolean;
}

/** Options for a toast. Unset options take the config's. */
export interface ToastOptions {
    /** Short heading above the message. */
    title?: string;

    /** Colour of the toast. */
    color?: AlertColor;

    /** Position of the toast's stack. */
    position?: ToastPosition;

    /** Milliseconds the toast is shown, or `0` to keep it. */
    duration?: number;

    /** Filled button beside the message. */
    action?: ToastAction;

    /** Whether the icon is shown. */
    icon?: boolean;

    /** Whether the toast can be dismissed. */
    dismissible?: boolean;

    /** Accessible name of the dismiss button. */
    dismissLabel?: string;

    /** How the toast is announced. */
    live?: AlertLive;
}

/** Changes that `ToastRef.update()` can make. */
export type ToastUpdate = Omit<ToastOptions, 'position' | 'action'> & {
    /** New message. */
    message?: string;

    /** New action, or `undefined` to remove it. */
    action?: ToastAction | undefined;
};

/** Messages that `promise()` shows for each state of the work. */
export interface ToastPromiseMessages<T> {
    /** Shown with a spinner while the work runs. */
    loading: string;

    /** Shown in `success` once the work resolves. */
    success: string | ((value: T) => string);

    /** Shown in `danger` once the work fails. */
    error: string | ((error: unknown) => string);
}
