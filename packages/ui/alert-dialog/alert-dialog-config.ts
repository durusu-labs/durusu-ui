import { Injector } from '@angular/core';
import { defineConfig } from '@durusu/base/config';
import { DialogCanDismiss, DialogPosition } from '@durusu/ui/dialog';

/** Object that can be used to configure one alert dialog. `undefined` options keep the default. */
export interface AlertDialogOptions<Data = unknown> {
    /** Data for the content: `injectDialogData()` in a component, `$implicit` in a template. */
    data?: Data | undefined;

    /** Parent of the content's injector. Defaults to the root injector. */
    injector?: Injector | undefined;

    /**
     * Whether Escape may close the alert dialog, as Cancel does.
     * Defaults to `true`. `false` suits one that is busy going ahead.
     */
    canDismiss?: DialogCanDismiss | undefined;

    /** Where the alert dialog sits. Defaults to the dialog config's. */
    position?: DialogPosition | undefined;

    /** Width of the pane, as a CSS length. Defaults to the dialog's `message-width` token. */
    width?: string | undefined;

    /** Whether focus returns to where it was when the alert dialog closes. Defaults to `true`. */
    restoreFocus?: boolean | undefined;

    /** Classes added to the overlay pane, as a theming scope. */
    panelClass?: string | readonly string[] | undefined;

    /** Classes added to the backdrop. */
    backdropClass?: string | readonly string[] | undefined;

    /** Accessible name of the alert dialog, in place of its title. */
    ariaLabel?: string | undefined;

    /** How long the alert dialog and its scrim take to enter. Defaults to the dialog theme's. */
    enterDuration?: string | number | undefined;

    /** How long the alert dialog and its scrim take to exit. Defaults to the dialog theme's. */
    exitDuration?: string | number | undefined;
}

/** Object that can be used to configure the message of `confirm()` and `alert()`. */
export interface AlertDialogMessageOptions extends Omit<AlertDialogOptions, 'data'> {
    /** Heading of the alert dialog, which names it: the question, with its verb. */
    title: string;

    /** Text under the title, which says what going ahead does. */
    message?: string;
}

/** Object that can be used to configure `confirm()`. */
export interface AlertDialogConfirmOptions extends AlertDialogMessageOptions {
    /** Label of the button that goes ahead, repeating the title's verb. */
    confirmLabel: string;

    /** Label of the cancel button. Defaults to the labels' `cancel`. */
    cancelLabel?: string;

    /** Whether going ahead destroys something. The button takes the danger colour. */
    destructive?: boolean;
}

/** Object that can be used to configure `alert()`. */
export interface AlertDialogAlertOptions extends AlertDialogMessageOptions {
    /** Label of the one button. Defaults to the labels' `ok`. */
    okLabel?: string;
}

/** Text used by alert dialogs, provided separately for localization. */
export interface AlertDialogLabels {
    /** Label of the button of `alert()`. Defaults to `'OK'`. */
    ok: string;

    /** Label of the cancel button of `confirm()`. Defaults to `'Cancel'`. */
    cancel: string;
}

/** Label definition for alert dialogs. */
const alertDialogLabels = defineConfig<AlertDialogLabels>('AlertDialogLabels', {
    ok: 'OK',
    cancel: 'Cancel'
});

/** Provides the alert dialog labels. Nested providers merge with their parents. */
export const provideAlertDialogLabels = alertDialogLabels.provide;

/**
 * Injects the current alert dialog labels.
 * @docs-private
 */
export const injectAlertDialogLabels = alertDialogLabels.inject;
