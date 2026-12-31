import { defineConfig } from '@durusu/base/config';
import { MeterDefaults } from '@durusu/base/meter';

/** Object that can be used to configure the default options for meters. */
export interface MeterConfig extends MeterDefaults {
    /** Whether the value and its band are written. */
    showValue: boolean;
}

/** Config definition for meters. */
const meterConfig = defineConfig<MeterConfig>('MeterConfig', {
    format: { maximumFractionDigits: 1 },
    showValue: true,
    showThresholds: true
});

/** Provides the default options for meters. Nested providers merge with their parents. */
export const provideMeterConfig = meterConfig.provide;

/**
 * Injects the current meter config.
 * @docs-private
 */
export const injectMeterConfig = meterConfig.inject;
