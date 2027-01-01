import { Injector } from '@angular/core';
import { ConfigOverrides, defineConfig } from '@durusu/base/config';
import { DrawerAutoFocus, DrawerCanDismiss, DrawerPosition, DrawerRole } from './drawer-types';

/** Object that can be used to configure the default options for drawers. */
export interface DrawerConfig {
    /** Edge of the viewport the drawer slides in from. Defaults to `'end'`. */
    position: DrawerPosition;

    /** Whether the drawer is modal, with a scrim and focus kept inside. Defaults to `true`. */
    modal: boolean;

    /** Whether the drawer floats off the viewport's edges. Defaults to `false`. */
    floating: boolean;

    /** Whether the drawer draws a close button in its header row. Defaults to `true`. */
    showCloseButton: boolean;

    /** Role of a modal drawer. Defaults to `'dialog'`. */
    role: DrawerRole;

    /** Where focus lands when the drawer opens. Defaults to `'first-tabbable'`. */
    autoFocus: DrawerAutoFocus;

    /** Whether focus returns to where it was when the drawer closes. Defaults to `true`. */
    restoreFocus: boolean;

    /** Whether the drawer closes on route navigation. Defaults to `true`. */
    closeOnNavigation: boolean;

    /** Classes added to the overlay pane, as a theming scope. */
    panelClass: string | readonly string[];

    /** Classes added to the scrim. */
    backdropClass: string | readonly string[];
}

/** Object that can be used to configure one drawer. `undefined` options keep the default. */
export interface DrawerOptions<Data = unknown> extends ConfigOverrides<DrawerConfig> {
    /** Data for the content: `injectDrawerData()` in a component, `$implicit` in a template. */
    data?: Data | undefined;

    /** Parent of the content's injector. Defaults to the root injector. */
    injector?: Injector | undefined;

    /** Whether Escape or a scrim click may close the drawer. Defaults to `true`. */
    canDismiss?: DrawerCanDismiss | undefined;

    /** Width of a `start` or `end` drawer, as a CSS length. Defaults to the `width` token. */
    width?: string | undefined;

    /** Height of a `top` or `bottom` drawer, as a CSS length. Defaults to its content's. */
    height?: string | undefined;

    /**
     * How long the drawer and its scrim take to enter, as a CSS time or a number of milliseconds.
     * Defaults to the theme's `enter-duration`. `0` shows the drawer at once.
     */
    enterDuration?: string | number | undefined;

    /** How long the drawer and its scrim take to exit. Defaults to the theme's `exit-duration`. */
    exitDuration?: string | number | undefined;

    /** Accessible name of the close button. Defaults to the labels' `close`. */
    closeLabel?: string | undefined;

    /** Accessible name of the drawer, in place of its title. */
    ariaLabel?: string | undefined;

    /** ID of the element that names the drawer. Defaults to its `drawerTitle`. */
    ariaLabelledby?: string | undefined;

    /** ID of the element that describes the drawer. Defaults to an `alertdialog`'s content. */
    ariaDescribedby?: string | undefined;
}

/** Config definition for drawers. */
const drawerConfig = defineConfig<DrawerConfig>('DrawerConfig', {
    position: 'end',
    modal: true,
    floating: false,
    showCloseButton: true,
    role: 'dialog',
    autoFocus: 'first-tabbable',
    restoreFocus: true,
    closeOnNavigation: true,
    panelClass: [],
    backdropClass: []
});

/** Provides the default options for drawers. Nested providers merge with their parents. */
export const provideDrawerConfig = drawerConfig.provide;

/**
 * Resolves the drawer config of an injector.
 * @docs-private
 */
export const resolveDrawerConfig = drawerConfig.resolve;

/** Text used by drawers, provided separately for localization. */
export interface DrawerLabels {
    /** Accessible name of the drawer's own close button. Defaults to `'Close'`. */
    close: string;
}

/** Label definition for drawers. */
const drawerLabels = defineConfig<DrawerLabels>('DrawerLabels', {
    close: 'Close'
});

/** Provides the drawer labels. Nested providers merge with their parents. */
export const provideDrawerLabels = drawerLabels.provide;

/**
 * Injects the current drawer labels.
 * @docs-private
 */
export const injectDrawerLabels = drawerLabels.inject;
