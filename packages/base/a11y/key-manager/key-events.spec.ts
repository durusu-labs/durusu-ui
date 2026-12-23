import { describe, expect, it } from 'vitest';
import { isEscapeDismissal } from './key-events';

describe('isEscapeDismissal', () => {
    const keydown = (init: KeyboardEventInit) =>
        new KeyboardEvent('keydown', { cancelable: true, ...init });

    it('accepts a plain Escape that nothing has handled', () => {
        expect(isEscapeDismissal(keydown({ key: 'Escape' }))).toBe(true);
    });

    it('refuses other keys, a modifier held, and an Escape already handled', () => {
        expect(isEscapeDismissal(keydown({ key: 'Enter' }))).toBe(false);
        expect(isEscapeDismissal(keydown({ key: 'Escape', shiftKey: true }))).toBe(false);
        const handled = keydown({ key: 'Escape' });
        handled.preventDefault();
        expect(isEscapeDismissal(handled)).toBe(false);
    });

    it('refuses an Escape that ends an input method composition', () => {
        expect(isEscapeDismissal(keydown({ key: 'Escape', isComposing: true }))).toBe(false);
    });
});
