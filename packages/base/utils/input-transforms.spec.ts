import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    cssLengthAttribute,
    durationAttribute,
    finiteNumberOr,
    nonNegativeNumberAttribute,
    optionalBooleanAttribute,
    optionalIntegerAttribute,
    optionalNumberAttribute,
    oneOfAttribute,
    optionalStringAttribute,
    percentAttribute,
    textOr,
    valueOr
} from './input-transforms';

afterEach(() => vi.restoreAllMocks());

const silenceWarnings = () => vi.spyOn(console, 'warn').mockImplementation(() => undefined);

describe('number transforms', () => {
    it('leave unset values unset and drop unreadable ones', () => {
        expect([undefined, null, ''].map(optionalNumberAttribute)).toEqual([
            undefined,
            undefined,
            undefined
        ]);
        expect(optionalNumberAttribute('250')).toBe(250);
        expect(optionalNumberAttribute('soon')).toBeUndefined();
        expect(optionalNumberAttribute(Infinity)).toBeUndefined();
    });

    it('drop fractions and negatives with a warning', () => {
        const warn = silenceWarnings();
        expect(optionalIntegerAttribute('2.5')).toBeUndefined();
        expect(nonNegativeNumberAttribute(-1)).toBeUndefined();
        expect(warn).toHaveBeenCalledTimes(2);
        expect(optionalIntegerAttribute('3')).toBe(3);
        expect(nonNegativeNumberAttribute(0)).toBe(0);
    });

    it('hold a percentage between 0 and 100', () => {
        expect(percentAttribute(140)).toBe(100);
        expect(percentAttribute('-5')).toBe(0);
    });
});

describe('optionalBooleanAttribute', () => {
    it('leaves unset values unset and reads the rest as an attribute', () => {
        expect(optionalBooleanAttribute(undefined)).toBeUndefined();
        expect(optionalBooleanAttribute(null)).toBeUndefined();
        expect(optionalBooleanAttribute('')).toBe(true);
        expect(optionalBooleanAttribute('false')).toBe(false);
    });
});

describe('text transforms', () => {
    it('trims text and leaves blank text unset', () => {
        expect(optionalStringAttribute('  Save ')).toBe('Save');
        expect(optionalStringAttribute('   ')).toBeUndefined();
    });

    it('reads durations in milliseconds or seconds', () => {
        expect(durationAttribute('300ms')).toBe(300);
        expect(durationAttribute('0.3s')).toBe(300);
        expect(durationAttribute(120)).toBe(120);
        silenceWarnings();
        expect(durationAttribute('soon')).toBeUndefined();
    });

    it('reads lengths, numbers as pixels', () => {
        expect(cssLengthAttribute(12)).toBe('12px');
        expect(cssLengthAttribute('0')).toBe('0');
        expect(cssLengthAttribute('1.5rem')).toBe('1.5rem');
        expect(cssLengthAttribute('calc(100% - 2rem)')).toBe('calc(100% - 2rem)');
        silenceWarnings();
        expect(cssLengthAttribute('wide')).toBeUndefined();
    });

    it('reads one of the allowed words and warns of the rest', () => {
        const warn = silenceWarnings();
        const words = { small: true, large: true } as const;
        expect(oneOfAttribute(words, ' large ', 'size')).toBe('large');
        expect(oneOfAttribute(words, 'huge', 'size')).toBeUndefined();
        expect(warn).toHaveBeenCalledOnce();
    });
});

describe('transforms with a default', () => {
    it('give it back for an unset value, and keep every other', () => {
        const none: readonly string[] = [];
        expect([null, undefined].map(valueOr(none))).toEqual([none, none]);
        expect([false, 0, ''].map(valueOr<unknown>('default'))).toEqual([false, 0, '']);
    });

    it('give it back for blank text, where text can not be blank', () => {
        expect([null, undefined, '', 'mine'].map(textOr('made'))).toEqual([
            'made',
            'made',
            'made',
            'mine'
        ]);
    });

    it('give it back for a number that is not finite', () => {
        const values = [null, undefined, 'soon', Number.NaN, Infinity, -Infinity, '4', -2];
        expect(values.map(finiteNumberOr(9))).toEqual([9, 9, 9, 9, 9, 9, 4, -2]);
    });
});
