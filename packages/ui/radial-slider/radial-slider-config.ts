import { defineConfig } from '@durusu/base/config';
import { MeterFormat } from '@durusu/base/meter';
import { Size } from '@durusu/ui/common';

/** Object that can be used to configure the default options for the radial slider. */
export interface RadialSliderConfig {
    /** Size of the dial. */
    size: Size;
    /** Format of the written and spoken value. */
    format: MeterFormat;
    /** Whether the wheel turns a focused radial slider. */
    wheel: boolean;
}

/** Config definition for the radial slider. */
const radialSliderConfig = defineConfig<RadialSliderConfig>('RadialSliderConfig', {
    size: 'medium',
    format: { maximumFractionDigits: 2 },
    wheel: false
});

/**
 * Provides the default options for the radial slider. Nested providers merge with their
 * parents.
 */
export const provideRadialSliderConfig = radialSliderConfig.provide;

/**
 * Injects the current radial slider config.
 * @docs-private
 */
export const injectRadialSliderConfig = radialSliderConfig.inject;
