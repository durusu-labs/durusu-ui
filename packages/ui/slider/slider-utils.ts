import { snapToStep } from '@durusu/base/utils';

/** Snaps a value to the step and bounds, keeping a range's ends `gap` apart. */
export function normalizeValue(
    value: unknown,
    range: boolean,
    min: number,
    max: number,
    step: number,
    gap: number
): number[] {
    const snap = (raw: unknown, fallback: number) => {
        const number =
            typeof raw === 'number' && !Number.isNaN(raw) ? raw : Number(raw ?? fallback);
        return snapToStep(Number.isNaN(number) ? fallback : number, min, max, step);
    };
    if (!range) return [snap(Array.isArray(value) ? value[0] : value, min)];
    const [rawStart, rawEnd] = Array.isArray(value) ? (value as readonly unknown[]) : [min, value];
    const [low, high] = [snap(rawStart, min), snap(rawEnd, max)].sort(
        (first, second) => first - second
    );
    // The end is pushed up to leave the gap; at the track's end the start is pulled down.
    const end = Math.max(high ?? max, snapToStep((low ?? min) + gap, min, max, step));
    return [Math.min(low ?? min, snapToStep(end - gap, min, max, step)), end];
}

/** Whether two value lists are equal. */
export function sameValues(first: readonly number[], second: readonly number[]): boolean {
    return first.length === second.length && first.every((value, index) => value === second[index]);
}
