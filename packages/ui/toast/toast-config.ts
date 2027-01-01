import { defineConfig } from '@durusu/base/config';
import { AlertColor } from '@durusu/ui/alert';
import { ToastPosition } from './toast-types';

/** Object that can be used to configure the default options for the toast. */
export interface ToastConfig {
    /** Position of the stack on the screen. Defaults to `'top-end'`. */
    position: ToastPosition;

    /** Milliseconds a toast is shown, or `0` to keep it. Defaults to `5000`. */
    duration: number;

    /** Milliseconds a toast with an action is shown, or `0` to keep it. Defaults to `8000`. */
    durationWithAction: number;

    /** Colour of a toast. Defaults to `'neutral'`. */
    color: AlertColor;

    /** Whether a toast shows its colour's icon. Defaults to `true`. */
    icon: boolean;

    /** Whether a toast can be dismissed. Defaults to `true`. */
    dismissible: boolean;

    /** Maximum toasts per position, or `0` for no limit. Defaults to `3`. */
    maxVisible: number;

    /** Whether toasts show in full as a list, rather than a deck. Defaults to `false`. */
    expanded: boolean;

    /** Key that moves focus to the newest toast, or `null`. Defaults to `'F8'`. */
    hotkey: string | null;
}

/** Config definition for the toast. */
const toastConfig = defineConfig<ToastConfig>('ToastConfig', {
    position: 'top-end',
    duration: 5000,
    durationWithAction: 8000,
    color: 'neutral',
    icon: true,
    dismissible: true,
    maxVisible: 3,
    expanded: false,
    hotkey: 'F8'
});

/** Provides the default options for the toast. Provide it at the root. */
export const provideToastConfig = toastConfig.provide;

/**
 * Injects the current toast config.
 * @docs-private
 */
export const injectToastConfig = toastConfig.inject;

/** Text used by the toast, provided separately for localization. */
export interface ToastLabels {
    /** Accessible name of the dismiss button. Defaults to `'Dismiss notification'`. */
    dismiss: string;

    /** Accessible name of the region. Defaults to `'Notifications'`. */
    region: string;
}

/** Label definition for the toast. */
const toastLabels = defineConfig<ToastLabels>('ToastLabels', {
    dismiss: 'Dismiss notification',
    region: 'Notifications'
});

/** Provides the toast labels. Nested providers merge with their parents. */
export const provideToastLabels = toastLabels.provide;

/**
 * Injects the current toast labels.
 * @docs-private
 */
export const injectToastLabels = toastLabels.inject;
