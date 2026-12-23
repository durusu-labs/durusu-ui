import { describe, expect, it } from 'vitest';
import { parseRatio } from './ratio';

describe('reading a ratio', () => {
    it('takes width to height, with a colon or a slash', () => {
        expect(parseRatio('4:3')).toBe('4 / 3');
        expect(parseRatio('16 / 9')).toBe('16 / 9');
        expect(parseRatio(' 1:1 ')).toBe('1 / 1');
    });

    it('takes a number, or a bare one, over one', () => {
        expect(parseRatio(1.5)).toBe('1.5 / 1');
        expect(parseRatio('2')).toBe('2 / 1');
    });

    it('refuses nothing, and a size of nothing', () => {
        expect(parseRatio(0)).toBeNull();
        expect(parseRatio(-1)).toBeNull();
        expect(parseRatio(Number.NaN)).toBeNull();
        expect(parseRatio('4:0')).toBeNull();
        expect(parseRatio('wide')).toBeNull();
        expect(parseRatio('')).toBeNull();
    });
});
