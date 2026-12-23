/**
 * How good a value is, judged as the HTML `<meter>` judges it: in the optimum's region, in a
 * region next to it, in the region furthest from it, or `'none'` without `low` or `high`.
 */
export type MeterState = 'none' | 'optimum' | 'caution' | 'critical';

/** Possible regions that `low` and `high` cut a range into. */
export type MeterRegion = 'low' | 'middle' | 'high';

/** The ends of a meter's range. */
export interface MeterRange {
    /** Least value. */
    min: number;
    /** Greatest value, raised to `min` when below it. */
    max: number;
}

/**
 * How a meter writes its numbers: 
 * `Intl.NumberFormat` options in the app's locale, or a function.
 * With `style: 'percent'` the value is written as its share of the range.
 */
export type MeterFormat = Intl.NumberFormatOptions | ((value: number, range: MeterRange) => string);

/** The defaults every judging meter takes from its own package's config. */
export interface MeterDefaults {
    /** How values are written when a meter has no `format` of its own. */
    format: MeterFormat;
    /** Whether `low` and `high` are drawn. */
    showThresholds: boolean;
}

/** A threshold drawn across a meter's track. */
export interface MeterThreshold {
    /** Which threshold it is. */
    name: 'low' | 'high';
    /** Where it sits along the range, from 0 to 1. */
    at: number;
}
