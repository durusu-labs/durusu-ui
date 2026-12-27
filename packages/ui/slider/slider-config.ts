import { defineConfig } from '@durusu/base/config';
import { Color, Orientation } from '@durusu/ui/common';

/** Object that can be used to configure the default options for sliders. */
export interface SliderConfig {
    /** Orientation of a slider. Defaults to `'horizontal'`. */
    orientation: Orientation;

    /** Whether a thumb shows its value while hovered, dragged or focused. Defaults to `false`. */
    showValue: boolean;

    /** Whether a tick marks every step along the track. Defaults to `false`. */
    showTicks: boolean;

    /** Colour role of the fill, the thumb and the halo. Defaults to `primary`. */
    color: Color | undefined;
}

/** Config definition for the slider. */
const sliderConfig = defineConfig<SliderConfig>('SliderConfig', {
    orientation: 'horizontal',
    showValue: false,
    showTicks: false,
    color: undefined
});

/** Provides the default options for sliders. Nested providers merge with their parents. */
export const provideSliderConfig = sliderConfig.provide;

/**
 * Injects the current slider config.
 * @docs-private
 */
export const injectSliderConfig = sliderConfig.inject;
