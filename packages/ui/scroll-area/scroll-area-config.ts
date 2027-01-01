import { defineConfig, resetInvalidNumbers } from '@durusu/base/config';
import { ScrollAreaButtons, ScrollAreaTrackPress, ScrollAreaVisibility } from './scroll-area-types';

/** Object that can be used to configure the default options for the scroll area. */
export interface ScrollAreaConfig {
    /** When the scrollbars show. Defaults to `'hover'`. */
    visibility: ScrollAreaVisibility;

    /** Delay in milliseconds before the scrollbars fade out after scrolling. Defaults to `600`. */
    hideDelay: number;

    /** Whether a shadow marks each edge with more content beyond it. Defaults to `false`. */
    showShadows: boolean;

    /** Whether a scroll area holding nothing focusable is a tab stop. Defaults to `true`. */
    focusable: boolean;

    /** Distance in pixels from the bottom at which `reachedBottom` emits. Defaults to `48`. */
    bottomThreshold: number;

    /** Step buttons at each end of a scrollbar. Defaults to `'none'`. */
    scrollButtons: ScrollAreaButtons;

    /** What a press on a scrollbar's track does. Defaults to `'jump'`. */
    trackPress: ScrollAreaTrackPress;

    /** Distance in pixels a step button scrolls. Defaults to `40`. */
    scrollStep: number;

    /** Delay in milliseconds before a held step button or track repeats. Defaults to `400`. */
    repeatDelay: number;

    /** Interval in milliseconds between repeats. Defaults to `50`. */
    repeatInterval: number;
}

/** Default scroll area options. */
const DEFAULTS: ScrollAreaConfig = {
    visibility: 'hover',
    hideDelay: 600,
    showShadows: false,
    focusable: true,
    bottomThreshold: 48,
    scrollButtons: 'none',
    trackPress: 'jump',
    scrollStep: 40,
    repeatDelay: 400,
    repeatInterval: 50
};

/** Config definition for the scroll area. */
const scrollAreaConfig = defineConfig<ScrollAreaConfig>('ScrollAreaConfig', DEFAULTS, config =>
    resetInvalidNumbers(
        config,
        ['hideDelay', 'bottomThreshold', 'scrollStep', 'repeatDelay', 'repeatInterval'],
        DEFAULTS,
        'durusu-scroll-area'
    )
);

/** Provides the default options for the scroll area. Nested providers merge with their parents. */
export const provideScrollAreaConfig = scrollAreaConfig.provide;

/**
 * Injects the current scroll area config.
 * @docs-private
 */
export const injectScrollAreaConfig = scrollAreaConfig.inject;
