import { defineConfig } from '@durusu/base/config';
import { MeterFormat } from '@durusu/base/meter';
import { Orientation } from '@durusu/ui/common';
import { MeterGroupLegendPosition } from './meter-group-types';

/** Defaults every meter group takes from its config. */
export interface MeterGroupDefaults {
    /** How the total and each part are written. */
    format: MeterFormat;
    /** Whether the parts' total is written. */
    showValue: boolean;
    /** Where the legend goes. */
    legend: MeterGroupLegendPosition;
}

/** Object that can be used to configure the default options for meter groups. */
export interface MeterGroupConfig extends MeterGroupDefaults {
    /** Which way the bar runs. A vertical bar fills from the bottom. */
    orientation: Orientation;
    /** Whether the legend's entries run in a wrapping row or one under another. */
    legendOrientation: Orientation;
}

/** Text used by meter groups, provided separately for localization. */
export interface MeterGroupLabelsConfig {
    /**
     * Gets the tooltip text of a hovered part.
     * @param label The part's label.
     * @param value The part's value, as the group writes it.
     */
    tooltipText: (label: string, value: string) => string;
}

/** Config definition for meter groups. */
const meterGroupConfig = defineConfig<MeterGroupConfig>('MeterGroupConfig', {
    format: { maximumFractionDigits: 1 },
    showValue: true,
    orientation: 'horizontal',
    legend: 'end',
    legendOrientation: 'horizontal'
});

/** Label definition for meter groups. */
const meterGroupLabelsConfig = defineConfig<MeterGroupLabelsConfig>('MeterGroupLabelsConfig', {
    tooltipText: (label, value) => `${label}: ${value}`
});

/** Provides the default options for meter groups. Nested providers merge with their parents. */
export const provideMeterGroupConfig = meterGroupConfig.provide;

/** Provides the meter group labels. Nested providers merge with their parents. */
export const provideMeterGroupLabels = meterGroupLabelsConfig.provide;

/**
 * Injects the current meter group config.
 * @docs-private
 */
export const injectMeterGroupConfig = meterGroupConfig.inject;

/**
 * Injects the current meter group labels.
 * @docs-private
 */
export const injectMeterGroupLabels = meterGroupLabelsConfig.inject;
