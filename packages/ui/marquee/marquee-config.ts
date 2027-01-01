import { defineConfig } from '@durusu/base/config';
import { Orientation } from '@durusu/ui/common';

/** Object that can be used to configure the default options for marquees. */
export interface MarqueeConfig {
    /** Axis the items move along. Defaults to `'horizontal'`. */
    orientation: Orientation;
    /** Speed of the items, in pixels per second. Defaults to 50. */
    speed: number;
    /** Whether the items stop while the pointer is over the marquee. Defaults to `true`. */
    pauseOnHover: boolean;
    /** Whether the items repeat until they fill the marquee. Defaults to `true`. */
    autoFill: boolean;
    /** Whether the items fade out at the two ends. Defaults to `true`. */
    showFade: boolean;
}

/** Config definition for the marquee. */
const marqueeConfig = defineConfig<MarqueeConfig>('MarqueeConfig', {
    orientation: 'horizontal',
    speed: 50,
    pauseOnHover: true,
    autoFill: true,
    showFade: true
});

/** Provides the default options for marquees. Nested providers merge with their parents. */
export const provideMarqueeConfig = marqueeConfig.provide;

/**
 * Injects the current marquee config.
 * @docs-private
 */
export const injectMarqueeConfig = marqueeConfig.inject;
