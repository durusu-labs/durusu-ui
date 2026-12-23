/** Holds a number between a least and a greatest value. */
export function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
}

/** Gets where a number sits between two ends, from 0 to 1. An empty range gives 0. */
export function fractionOf(value: number, min: number, max: number): number {
    return max > min ? clamp((value - min) / (max - min), 0, 1) : 0;
}

/** Gets the decimal places a number is written with, counting exponents such as `1e-7`. */
export function decimalPlaces(value: number): number {
    if (!Number.isFinite(value)) return 0;
    const [mantissa = '', exponent = '0'] = String(value).split('e');
    const point = mantissa.indexOf('.');
    return Math.max(0, (point === -1 ? 0 : mantissa.length - point - 1) - Number(exponent));
}

/** Rounds a number to some decimal places, so that 0.1 + 0.2 gives 0.3. */
export function roundTo(value: number, places: number): number {
    const factor = 10 ** places;
    // Adding 0 turns -0 into 0. Past what a number can scale to, as for a step of 1e-320, the value
    // is kept.
    if (!Number.isFinite(value * factor)) return value + 0;
    return Math.round(value * factor) / factor + 0;
}

/**
 * Gets the value on the step grid nearest `value`, counted from `min` and held within the range,
 * as a native range input snaps. 
 * A step of 0 or less is 1, and a value that is not finite is `min`.
 */
export function snapToStep(value: number, min: number, max: number, step: number): number {
    if (!(max > min) || !Number.isFinite(value)) return min;
    const size = step > 0 ? step : 1;
    const steps = Math.round((clamp(value, min, max) - min) / size);
    // A range that is no whole number of steps tops out at the last step before `max`.
    const lastStep = Math.floor((max - min) / size + 1e-9);
    // A step too small to count in is no grid at all.
    if (!Number.isFinite(lastStep)) return clamp(value, min, max);
    const places = Math.max(decimalPlaces(size), decimalPlaces(min));
    return roundTo(min + Math.min(steps, lastStep) * size, places);
}

/**
 * Gets the offset that moves a position onto a whole device pixel, in CSS pixels. `round` picks
 * the pixel: the nearest by default, `Math.floor` or `Math.ceil` for the one on a side.
 */
export function devicePixelOffset(
    position: number,
    devicePixelRatio: number,
    round: (value: number) => number = Math.round
): number {
    const ratio = devicePixelRatio > 0 ? devicePixelRatio : 1;
    return round(position * ratio) / ratio - position;
}
