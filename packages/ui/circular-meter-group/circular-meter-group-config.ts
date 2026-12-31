import { defineConfig } from '@durusu/base/config';
import { MeterGroupDefaults } from '@durusu/ui/meter-group';
import { CircularMeterLabelPosition } from '@durusu/ui/circular-meter';
import { Size } from '@durusu/ui/common';

/** Object that can be used to configure the default options for the circular meter group. */
export interface CircularMeterGroupConfig extends MeterGroupDefaults {
    /** Size of the ring. */
    size: Size;
    /** Place of the label at the medium and large sizes. */
    labelPosition: CircularMeterLabelPosition;
}

/** Config definition for the circular meter group. */
const circularMeterGroupConfig = defineConfig<CircularMeterGroupConfig>(
    'CircularMeterGroupConfig',
    {
        format: { maximumFractionDigits: 1 },
        showValue: true,
        legend: 'end',
        size: 'large',
        labelPosition: 'inside'
    }
);

/**
 * Provides the default options for the circular meter group. Nested providers merge with their
 * parents. Its labels are the meter group's.
 */
export const provideCircularMeterGroupConfig = circularMeterGroupConfig.provide;

/**
 * Injects the current circular meter group config.
 * @docs-private
 */
export const injectCircularMeterGroupConfig = circularMeterGroupConfig.inject;
