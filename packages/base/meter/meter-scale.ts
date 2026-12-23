import { clamp } from '@durusu/base/utils';
import { MeterRange, MeterRegion, MeterState } from './meter-types';

/** The numbers a meter is given. 
 * A number that is not finite counts as unset, and an unset value as 0. 
 */
export interface MeterScaleInput {
    value: number;
    min: number;
    max: number;
    low?: number | undefined;
    high?: number | undefined;
    optimum?: number | undefined;
}

/** A meter's numbers made consistent, as the HTML `<meter>` makes them. */
export interface MeterScale extends MeterRange {
    /** The value, held inside the range. */
    value: number;
    /** Where the low region ends, held inside the range. */
    low: number;
    /** Where the high region starts, held between `low` and `max`. */
    high: number;
    /** The best value, held inside the range. */
    optimum: number;
    /** Whether `low` or `high` was given, without which the value is not judged. */
    judged: boolean;
}

function isFiniteNumber(value: number | undefined): value is number {
    return value !== undefined && Number.isFinite(value);
}

/** Gets the middle of a range, without overflowing for the largest numbers. */
function middleOf(min: number, max: number): number {
    const middle = min + (max - min) / 2;
    return Number.isFinite(middle) ? middle : min / 2 + max / 2;
}

/**
 * Makes a meter's numbers consistent by the HTML `<meter>` rules. 
 * `low` defaults to `min`, `high` to `max` and `optimum` to the middle.
 */
export function resolveScale(input: MeterScaleInput): MeterScale {
    const min = isFiniteNumber(input.min) ? input.min : 0;
    const max = isFiniteNumber(input.max) ? Math.max(min, input.max) : Math.max(min, 1);
    const value = clamp(isFiniteNumber(input.value) ? input.value : 0, min, max);
    const low = isFiniteNumber(input.low) ? clamp(input.low, min, max) : min;
    const high = isFiniteNumber(input.high) ? clamp(input.high, low, max) : max;
    const optimum = clamp(
        isFiniteNumber(input.optimum) ? input.optimum : middleOf(min, max),
        min,
        max
    );
    const judged = isFiniteNumber(input.low) || isFiniteNumber(input.high);
    return { min, max, value, low, high, optimum, judged };
}

/** Gets the region a number falls in. `low` and `high` themselves are in the middle. */
export function regionOf(scale: MeterScale, value: number): MeterRegion {
    if (value < scale.low) return 'low';
    if (value > scale.high) return 'high';
    return 'middle';
}

/** Gets how good each region is, judged by its distance from the optimum's region. */
export function regionStates(scale: MeterScale): Record<MeterRegion, MeterState> {
    const best = regionOf(scale, scale.optimum);
    if (best === 'middle') return { low: 'caution', middle: 'optimum', high: 'caution' };
    if (best === 'low') return { low: 'optimum', middle: 'caution', high: 'critical' };
    return { low: 'critical', middle: 'caution', high: 'optimum' };
}

/** Gets how good a meter's value is, or `'none'` when it is not judged. */
export function stateOf(scale: MeterScale): MeterState {
    return scale.judged ? regionStates(scale)[regionOf(scale, scale.value)] : 'none';
}
