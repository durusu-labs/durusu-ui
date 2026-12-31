import { resetInvalidNumbers, defineConfig } from '@durusu/base/config';
import { PopoverAutoFocus, PopoverScrollBehavior } from './popover-types';

/** Object that can be used to configure the default options for the popover. */
export interface PopoverConfig {
    /** Whether the popover is modal, behind an invisible backdrop. Defaults to `false`. */
    modal: boolean;

    /** Classes added to the backdrop of a modal popover. */
    backdropClass: string | readonly string[];

    /** Whether a click outside the popover and its trigger closes it. Defaults to `true`. */
    closeOnOutsideClick: boolean;

    /** Whether Escape closes the popover. Defaults to `true`. */
    closeOnEscape: boolean;

    /** Whether focus returns to the trigger after a keyboard or programmatic close. */
    restoreFocus: boolean;

    /** Where focus lands when the popover opens. Defaults to `'first-tabbable'`. */
    autoFocus: PopoverAutoFocus;

    /** Whether the popover draws an arrow that points at its trigger. Defaults to `true`. */
    showArrow: boolean;

    /** Least distance in pixels to the viewport's edge. Defaults to `8`. */
    viewportMargin: number;

    /** Behaviour as an ancestor of the trigger scrolls. Defaults to `'reposition'`. */
    scrollBehavior: PopoverScrollBehavior;

    /** Classes added to every popover's overlay pane. */
    panelClass: string | readonly string[];
}

/** Default popover options. */
const POPOVER_CONFIG_DEFAULTS: PopoverConfig = {
    modal: false,
    backdropClass: [],
    closeOnOutsideClick: true,
    closeOnEscape: true,
    restoreFocus: true,
    autoFocus: 'first-tabbable',
    showArrow: true,
    viewportMargin: 8,
    scrollBehavior: 'reposition',
    panelClass: []
};

/** Config definition for the popover. */
const popoverConfig = defineConfig<PopoverConfig>(
    'PopoverConfig',
    POPOVER_CONFIG_DEFAULTS,
    config =>
        resetInvalidNumbers(config, ['viewportMargin'], POPOVER_CONFIG_DEFAULTS, 'durusuPopover')
);

/** Provides the default options for the popover. Nested providers merge with their parents. */
export const providePopoverConfig = popoverConfig.provide;

/**
 * Injects the current popover config.
 * @docs-private
 */
export const injectPopoverConfig = popoverConfig.inject;
