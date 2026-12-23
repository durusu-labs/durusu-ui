import { fractionOf } from '@durusu/base/utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { numberWriter } from './meter-format';
import { regionStates, resolveScale, stateOf } from './meter-scale';

afterEach(() => {
    vi.restoreAllMocks();
});

describe('the scale', () => {
    it('raises a max below min, and holds the value inside', () => {
        expect(resolveScale({ value: 5, min: 10, max: 2 })).toMatchObject({
            min: 10,
            max: 10,
            value: 10
        });
        expect(resolveScale({ value: -4, min: 0, max: 100 }).value).toBe(0);
        expect(resolveScale({ value: 140, min: 0, max: 100 }).value).toBe(100);
    });

    it('falls back as the HTML meter does: low to min, high to max, optimum to the middle', () => {
        expect(resolveScale({ value: 1, min: 20, max: 80 })).toMatchObject({
            low: 20,
            high: 80,
            optimum: 50,
            judged: false
        });
    });

    it('holds low and optimum in the range, and high between low and max', () => {
        const scale = resolveScale({ value: 0, min: 0, max: 10, low: -5, high: 40, optimum: 99 });
        expect(scale).toMatchObject({ low: 0, high: 10, optimum: 10, judged: true });
        expect(resolveScale({ value: 0, min: 0, max: 10, low: 7, high: 3 }).high).toBe(7);
    });

    it('treats a number that is not finite as unset', () => {
        const scale = resolveScale({ value: NaN, min: NaN, max: Infinity, low: NaN });
        expect(scale).toMatchObject({ min: 0, max: 1, value: 0, judged: false });
    });

    it('reads an empty range as 0 along it', () => {
        expect(fractionOf(5, 5, 5)).toBe(0);
        expect(fractionOf(50, 0, 200)).toBe(0.25);
    });

    it('does not judge without low or high', () => {
        expect(stateOf(resolveScale({ value: 90, min: 0, max: 100, optimum: 0 }))).toBe('none');
    });

    it('judges a battery: higher is better', () => {
        const at = (value: number) =>
            stateOf(resolveScale({ value, min: 0, max: 100, low: 20, high: 50, optimum: 100 }));
        expect(at(95)).toBe('optimum');
        expect(at(35)).toBe('caution');
        expect(at(10)).toBe('critical');
    });

    it('judges a disk: lower is better', () => {
        const at = (value: number) =>
            stateOf(resolveScale({ value, min: 0, max: 100, low: 70, high: 90, optimum: 0 }));
        expect(at(40)).toBe('optimum');
        expect(at(80)).toBe('caution');
        expect(at(97)).toBe('critical');
    });

    it('judges a temperature: the middle is best, both ends fair', () => {
        const scale = (value: number) =>
            resolveScale({ value, min: 0, max: 40, low: 18, high: 24, optimum: 21 });
        expect(stateOf(scale(21))).toBe('optimum');
        expect(stateOf(scale(10))).toBe('caution');
        expect(stateOf(scale(35))).toBe('caution');
        expect(regionStates(scale(0))).toEqual({
            low: 'caution',
            middle: 'optimum',
            high: 'caution'
        });
    });

    it('puts low and high themselves in the middle region', () => {
        const at = (value: number) =>
            stateOf(resolveScale({ value, min: 0, max: 100, low: 20, high: 50, optimum: 100 }));
        expect(at(20)).toBe('caution');
        expect(at(50)).toBe('caution');
        expect(at(50.01)).toBe('optimum');
    });
});

describe('writing numbers', () => {
    const range = { min: 0, max: 200 };

    it('writes in a locale', () => {
        expect(numberWriter({ maximumFractionDigits: 1 }, 'de-DE')(1234.56, range)).toBe('1.234,6');
    });

    it('writes a percentage as the share of the range', () => {
        expect(numberWriter({ style: 'percent' }, 'en-US')(50, range)).toBe('25%');
    });

    it('takes a function as it is', () => {
        const own = (value: number) => `#${String(value)}`;
        expect(numberWriter(own, 'en-US')).toBe(own);
    });

    it('writes plain numbers for bad options, and warns', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        expect(numberWriter({ style: 'unit' }, 'en-US')(3, range)).toBe('3');
        expect(warn).toHaveBeenCalled();
    });
});
