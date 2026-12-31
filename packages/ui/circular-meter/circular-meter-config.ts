import { defineConfig } from '@durusu/base/config';
import { MeterDefaults } from '@durusu/base/meter';
import { Size } from '@durusu/ui/common';
import { CircularMeterLabelPosition } from './circular-meter-types';

/** Object that can be used to configure the default options for the circular meter. */
export interface CircularMeterConfig extends MeterDefaults {
    /** Size of the ring. */
    size: Size;
    /** Place of the label at the medium and large sizes. */
    labelPosition: CircularMeterLabelPosition;
}

/** Config definition for the circular meter. */
const circularMeterConfig = defineConfig<CircularMeterConfig>('CircularMeterConfig', {
    format: { maximumFractionDigits: 1 },
    showThresholds: true,
    size: 'medium',
    labelPosition: 'below'
});

/** Provides the default options for the circular meter. Nested providers merge with their parents. */
export const provideCircularMeterConfig = circularMeterConfig.provide;

/**
 * Injects the current circular meter config.
 * @docs-private
 */
export const injectCircularMeterConfig = circularMeterConfig.inject;
