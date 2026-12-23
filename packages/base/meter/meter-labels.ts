import { defineConfig } from '@durusu/base/config';

/** The words every judging meter says. */
export interface MeterLabelsConfig {
    /** Word after a value in the optimum region. An empty word says nothing. */
    optimum: string;
    /** Word after a value in a caution region. */
    caution: string;
    /** Word after a value in the critical region. */
    critical: string;
    /** Gets the spoken text from the written value and its region's word, which may be `''`. */
    valueText: (value: string, state: string) => string;
}

/** The meter labels with their defaults. */
const meterLabelsConfig = defineConfig<MeterLabelsConfig>('MeterLabelsConfig', {
    optimum: 'good',
    caution: 'fair',
    critical: 'poor',
    valueText: (value, state) => (state ? `${value}, ${state}` : value)
});

/** Configures the words of every judging meter in this injector and below. */
export const provideMeterLabels = meterLabelsConfig.provide;

/**
 * Gets the meter labels for the current injection context.
 * @docs-private
 */
export const injectMeterLabels = meterLabelsConfig.inject;
