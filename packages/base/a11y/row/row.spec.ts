import { describe, expect, it } from 'vitest';
import { ariaCurrent, rowCurrentAttribute } from './row';

describe('rowCurrentAttribute', () => {
    it('reads a boolean attribute', () => {
        expect(rowCurrentAttribute('')).toBe(true);
        expect(rowCurrentAttribute('true')).toBe(true);
        expect(rowCurrentAttribute(true)).toBe(true);
        expect(rowCurrentAttribute('false')).toBe(false);
        expect(rowCurrentAttribute(false)).toBe(false);
        expect(rowCurrentAttribute(null)).toBe(false);
        expect(rowCurrentAttribute(undefined)).toBe(false);
    });

    it('keeps an aria-current kind', () => {
        for (const kind of ['page', 'step', 'location', 'date', 'time'] as const) {
            expect(rowCurrentAttribute(kind)).toBe(kind);
        }
    });

    it('reads any other text as on', () => {
        expect(rowCurrentAttribute('yes' as never)).toBe(true);
    });
});

describe('ariaCurrent', () => {
    it('is page for a current link, true for anything else, and none when not current', () => {
        expect(ariaCurrent(true, true)).toBe('page');
        expect(ariaCurrent(true, false)).toBe('true');
        expect(ariaCurrent('step', true)).toBe('step');
        expect(ariaCurrent(false, true)).toBeNull();
    });
});
