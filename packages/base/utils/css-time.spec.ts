import { describe, expect, it } from 'vitest';

import { cssTime } from './css-time';
import { devicePixelOffset } from './numbers';

describe('cssTime', () => {
    it('reads a number, or a string of digits, as milliseconds', () => {
        expect(cssTime(150)).toBe('max(1ms, 150ms)');
        expect(cssTime('150')).toBe('max(1ms, 150ms)');
    });

    it('keeps a CSS time as it is written', () => {
        expect(cssTime('0.4s')).toBe('max(1ms, 0.4s)');
        expect(cssTime('var(--slow)')).toBe('max(1ms, var(--slow))');
    });

    it('gives nothing for no duration', () => {
        expect(cssTime(undefined)).toBeNull();
        expect(cssTime('')).toBeNull();
    });
});

describe('devicePixelOffset', () => {
    it('gets the offset to the nearest whole device pixel', () => {
        expect(devicePixelOffset(440.5, 1)).toBe(0.5);
        expect(devicePixelOffset(440.25, 2)).toBe(0.25);
        expect(devicePixelOffset(440, 1)).toBe(0);
    });

    it('rounds to the side it is told', () => {
        expect(devicePixelOffset(160.25, 1, Math.ceil)).toBe(0.75);
        expect(devicePixelOffset(160.25, 1, Math.floor)).toBe(-0.25);
    });
});
