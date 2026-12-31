import { resetInvalidNumbers, defineConfig } from '@durusu/base/config';

/** Object that can be used to configure the default options for the tooltip. */
export interface TooltipConfig {
    /** Delay in milliseconds before showing on hover. Defaults to `500`. */
    openDelay: number;

    /** Delay in milliseconds before hiding once the pointer leaves. Defaults to `0`. */
    closeDelay: number;

    /** Milliseconds after a hide during which the next tooltip shows at once. Defaults to `300`. */
    skipDelayWindow: number;

    /** Time in milliseconds a press is held to show the tooltip on touch. Defaults to `500`. */
    touchLongPressDelay: number;

    /** Minimum distance in pixels from the viewport's edge. Defaults to `8`. */
    viewportMargin: number;

    /** Whether the tooltip stays shown while the pointer is over it. Defaults to `true`. */
    hoverable: boolean;

    /** Whether the tooltip draws an arrow. Defaults to `true`. */
    showArrow: boolean;

    /** Whether a long press shows the tooltip on touch. Defaults to `true`. */
    touchGestures: boolean;

    /** Classes added to the overlay pane. */
    panelClass: string | readonly string[];
}

/** Default options for the tooltip. */
const TOOLTIP_CONFIG_DEFAULTS: TooltipConfig = {
    openDelay: 500,
    closeDelay: 0,
    skipDelayWindow: 300,
    touchLongPressDelay: 500,
    viewportMargin: 8,
    hoverable: true,
    showArrow: true,
    touchGestures: true,
    panelClass: []
};

/** Config definition for the tooltip. */
const tooltipConfig = defineConfig<TooltipConfig>(
    'TooltipConfig',
    TOOLTIP_CONFIG_DEFAULTS,
    config =>
        resetInvalidNumbers(
            config,
            ['openDelay', 'closeDelay', 'skipDelayWindow', 'touchLongPressDelay', 'viewportMargin'],
            TOOLTIP_CONFIG_DEFAULTS,
            'durusuTooltip'
        )
);

/** Provides the default options for the tooltip. Nested providers merge with their parents. */
export const provideTooltipConfig = tooltipConfig.provide;

/**
 * Injects the current tooltip config.
 * @docs-private
 */
export const injectTooltipConfig = tooltipConfig.inject;
