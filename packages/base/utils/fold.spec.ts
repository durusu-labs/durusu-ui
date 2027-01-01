import { describe, expect, it, vi } from 'vitest';
import { fold } from './fold';

describe('fold', () => {
    it('folds case alike in every locale', () => {
        const turkish = vi.spyOn(String.prototype, 'toLocaleLowerCase').mockReturnValue('ı');
        expect(fold('IĞDIR')).toBe('igdir');
        turkish.mockRestore();
    });

    it('folds case and accents, one unit for one', () => {
        expect(fold('São Paulo')).toBe('sao paulo');
        expect(fold('Zürich')).toBe('zurich');
        expect(fold('PLAIN text')).toBe('plain text');
        expect(fold('Ærø').length).toBe(3);
    });
});
