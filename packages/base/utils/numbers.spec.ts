import { describe, expect, it } from 'vitest';
import { clamp, decimalPlaces, fractionOf, roundTo, snapToStep } from './numbers';

describe('numbers', () => {
    it('clamps to a range', () => {
        expect(clamp(5, 0, 3)).toBe(3);
        expect(clamp(-1, 0, 3)).toBe(0);
    });

    it('gives a fraction of a range, 0 for an empty one', () => {
        expect(fractionOf(50, 0, 200)).toBe(0.25);
        expect(fractionOf(5, 5, 5)).toBe(0);
        expect(fractionOf(300, 0, 200)).toBe(1);
    });

    it('counts decimal places, exponents included', () => {
        expect(decimalPlaces(0.25)).toBe(2);
        expect(decimalPlaces(1e-7)).toBe(7);
        expect(decimalPlaces(10)).toBe(0);
    });

    it('rounds without floating point noise', () => {
        expect(roundTo(0.1 + 0.2, 2)).toBe(0.3);
        expect(Object.is(roundTo(-0.0001, 2), 0)).toBe(true);
    });

    it('snaps to the step grid from min, as a native range input does', () => {
        expect(snapToStep(0.34, 0, 1, 0.1)).toBe(0.3);
        expect(snapToStep(97, 0, 10, 3)).toBe(9);
        expect(snapToStep(4, 1, 10, 2)).toBe(5);
        expect(snapToStep(7, 0, 10, 0)).toBe(7);
        expect(snapToStep(Number.NaN, 2, 10, 1)).toBe(2);
    });
});
