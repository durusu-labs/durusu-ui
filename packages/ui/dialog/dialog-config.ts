import { Injector } from '@angular/core';
import { ConfigOverrides, defineConfig } from '@durusu/base/config';
import {
    DialogAutoFocus,
    DialogCanDismiss,
    DialogFullscreen,
    DialogPosition,
    DialogRole
} from './dialog-types';

/** Object that can be used to configure the default options for dialogs. */
export interface DialogConfig {
    /** Role of the dialog. Defaults to `'dialog'`. */
    role: DialogRole;

    /**
     * Whether the dialog keeps the page out of reach, behind a scrim. Defaults to `true`.
     * With `false` the page stays in use beside it and scrolls, and Tab can leave it.
     */
    modal: boolean;

    /** Where the dialog sits. Defaults to `'center'`. */
    position: DialogPosition;

    /** Where focus lands when the dialog opens. Defaults to `'first-tabbable'`. */
    autoFocus: DialogAutoFocus;

    /** Whether focus returns to where it was when the dialog closes. Defaults to `true`. */
    restoreFocus: boolean;

    /** Whether the dialog closes on route navigation. Defaults to `true`. */
    closeOnNavigation: boolean;

    /**
     * Whether a click on the scrim closes the dialog, as Escape does. Defaults to `true`.
     * With `false` the click is refused and the dialog pulses.
     */
    closeOnBackdropClick: boolean;

    /** Classes added to the overlay pane, as a theming scope. */
    panelClass: string | readonly string[];

    /** Classes added to the backdrop. */
    backdropClass: string | readonly string[];

    /** Whether the dialog fills the screen. Defaults to `false`. */
    fullscreen: DialogFullscreen;

    /** Media query where `fullscreen: 'auto'` fills the screen. Defaults to narrow screens. */
    fullscreenMedia: string;

    /** Whether the dialog draws a close button at its top-end corner. Defaults to `true`. */
    showCloseButton: boolean;

    /** Whether the dialog moves when its header or title is dragged. Defaults to `false`. */
    draggable: boolean;
}

/** Object that can be used to configure one dialog. `undefined` options keep the default. */
export interface DialogOptions<Data = unknown> extends ConfigOverrides<DialogConfig> {
    /** Data for the content: `injectDialogData()` in a component, `$implicit` in a template. */
    data?: Data | undefined;

    /** Parent of the content's injector. Defaults to the root injector. */
    injector?: Injector | undefined;

    /** Whether Escape or a backdrop click may close the dialog. Defaults to `true`. */
    canDismiss?: DialogCanDismiss | undefined;

    /** Width of the pane, as a CSS length. Defaults to the content's width. */
    width?: string | undefined;

    /** Height of the pane, as a CSS length. */
    height?: string | undefined;

    /** Largest width of the pane, as a CSS length. Defaults to the theme's. */
    maxWidth?: string | undefined;

    /** Largest height of the pane, as a CSS length. Defaults to the theme's. */
    maxHeight?: string | undefined;

    /** Accessible name of the dialog, in place of its title. */
    ariaLabel?: string | undefined;

    /** ID of the element that names the dialog. Defaults to its `dialogTitle`. */
    ariaLabelledby?: string | undefined;

    /** ID of the element that describes the dialog. Defaults to an `alertdialog`'s content. */
    ariaDescribedby?: string | undefined;

    /** Whether the dialog opens maximized, as a `dialogMaximize` button sets it. */
    maximized?: boolean | undefined;

    /** Accessible name of the close button. Defaults to the labels' `close`. */
    closeLabel?: string | undefined;

    /**
     * How long the dialog and its scrim take to enter, as a CSS time or a number of milliseconds.
     * Defaults to the theme's `enter-duration`. `0` shows the dialog at once.
     */
    enterDuration?: string | number | undefined;

    /** How long the dialog and its scrim take to exit. Defaults to the theme's `exit-duration`. */
    exitDuration?: string | number | undefined;
}

/** Config definition for dialogs. */
const dialogConfig = defineConfig<DialogConfig>('DialogConfig', {
    role: 'dialog',
    modal: true,
    position: 'center',
    autoFocus: 'first-tabbable',
    restoreFocus: true,
    closeOnNavigation: true,
    closeOnBackdropClick: true,
    panelClass: [],
    backdropClass: [],
    fullscreen: false,
    fullscreenMedia: '(max-width: 37.49em)',
    showCloseButton: true,
    draggable: false
});

/** Provides the default options for dialogs. Nested providers merge with their parents. */
export const provideDialogConfig = dialogConfig.provide;

/**
 * Resolves the dialog config of an injector.
 * @docs-private
 */
export const resolveDialogConfig = dialogConfig.resolve;

/** Text used by dialogs, provided separately for localization. */
export interface DialogLabels {
    /** Label of the cancel button of `prompt()`. */
    cancel: string;

    /** Accessible name of the dialog's own close button. Defaults to `'Close'`. */
    close: string;

    /** Accessible name of a `dialogMaximize` button. */
    maximize: string;

    /** Error of `prompt()` when its field is `required` and empty. */
    required: string;
}

/** Label definition for dialogs. */
const dialogLabels = defineConfig<DialogLabels>('DialogLabels', {
    cancel: 'Cancel',
    close: 'Close',
    maximize: 'Maximize',
    required: 'Enter a value.'
});

/** Provides the dialog labels. Nested providers merge with their parents. */
export const provideDialogLabels = dialogLabels.provide;

/**
 * Injects the current dialog labels.
 * @docs-private
 */
export const injectDialogLabels = dialogLabels.inject;
