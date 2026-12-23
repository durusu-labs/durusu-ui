import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    colorAttribute,
    colorWithNeutralAttribute,
    orientationAttribute,
    sizeAttribute
} from './scale-transforms';
import { Color, Orientation, Size } from './scales';

// Every word of each scale, keyed by its type so a word added to the type must be added here.
const COLORS = Object.keys({
    primary: 0,
    secondary: 0,
    tertiary: 0,
    success: 0,
    warning: 0,
    danger: 0,
    info: 0
} satisfies Record<Color, 0>);
const SIZES = Object.keys({ small: 0, medium: 0, large: 0 } satisfies Record<Size, 0>);
const ORIENTATIONS = Object.keys({ horizontal: 0, vertical: 0 } satisfies Record<Orientation, 0>);

let warnSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => vi.restoreAllMocks());

describe('scale transforms', () => {
    it('keep every word of their scale', () => {
        expect(COLORS.map(word => colorAttribute(word as never))).toEqual(COLORS);
        expect(COLORS.map(word => colorWithNeutralAttribute(word as never))).toEqual(COLORS);
        expect(colorWithNeutralAttribute('neutral')).toBe('neutral');
        expect(SIZES.map(word => sizeAttribute(word as never))).toEqual(SIZES);
        expect(ORIENTATIONS.map(word => orientationAttribute(word as never))).toEqual(ORIENTATIONS);
        expect(warnSpy).not.toHaveBeenCalled();
    });

    it('read words trimmed, and leave unset and blank values unset without a warning', () => {
        expect(sizeAttribute(' small ' as never)).toBe('small');
        for (const transform of [
            colorAttribute,
            colorWithNeutralAttribute,
            sizeAttribute,
            orientationAttribute
        ]) {
            for (const value of [null, undefined, '', '  ']) {
                expect(transform(value as never)).toBeUndefined();
            }
        }
        expect(warnSpy).not.toHaveBeenCalled();
    });

    it('drop a word of another scale, another case or another type with a warning', () => {
        expect(colorAttribute('neutral' as never)).toBeUndefined();
        expect(sizeAttribute('Small' as never)).toBeUndefined();
        expect(sizeAttribute('primary' as never)).toBeUndefined();
        expect(orientationAttribute(3 as never)).toBeUndefined();
        const circular: Record<string, unknown> = {};
        circular['self'] = circular;
        expect(colorWithNeutralAttribute(circular as never)).toBeUndefined();
        expect(warnSpy).toHaveBeenCalledTimes(5);
    });
});
