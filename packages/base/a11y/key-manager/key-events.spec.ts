import { describe, expect, it } from 'vitest';
import { isCommandShortcut, isEscapeDismissal, isHeldPress } from './key-events';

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

describe('isHeldPress', () => {
    const keydown = (init: KeyboardEventInit) => new KeyboardEvent('keydown', init);

    it('is a repeat of Enter or Space, not their first press nor another key held', () => {
        expect(isHeldPress(keydown({ key: 'Enter', repeat: true }))).toBe(true);
        expect(isHeldPress(keydown({ key: ' ', repeat: true }))).toBe(true);
        expect(isHeldPress(keydown({ key: 'Enter' }))).toBe(false);
        expect(isHeldPress(keydown({ key: 'ArrowDown', repeat: true }))).toBe(false);
    });
});

describe('isCommandShortcut', () => {
    const keydown = (init: KeyboardEventInit) =>
        new KeyboardEvent('keydown', { cancelable: true, ctrlKey: true, ...init });

    it('accepts the key with Ctrl or ⌘, in either case', () => {
        expect(isCommandShortcut(keydown({ key: 'k' }), 'k')).toBe(true);
        expect(isCommandShortcut(keydown({ key: 'K' }), 'k')).toBe(true);
        expect(isCommandShortcut(keydown({ key: 'k' }), 'K')).toBe(true);
        expect(isCommandShortcut(keydown({ key: 'k', ctrlKey: false, metaKey: true }), 'k')).toBe(
            true
        );
    });

    it('refuses other keys, other modifiers, and a key already handled', () => {
        expect(isCommandShortcut(keydown({ key: 'j' }), 'k')).toBe(false);
        expect(isCommandShortcut(keydown({ key: 'k', ctrlKey: false }), 'k')).toBe(false);
        expect(isCommandShortcut(keydown({ key: 'k', shiftKey: true }), 'k')).toBe(false);
        expect(isCommandShortcut(keydown({ key: 'k', altKey: true }), 'k')).toBe(false);
        const handled = keydown({ key: 'k' });
        handled.preventDefault();
        expect(isCommandShortcut(handled, 'k')).toBe(false);
    });

    it('goes by the place of the key only on a layout with no Latin letters', () => {
        expect(isCommandShortcut(keydown({ key: 'л', code: 'KeyK' }), 'k')).toBe(true);
        // On Dvorak the key in the place of K writes a T.
        expect(isCommandShortcut(keydown({ key: 't', code: 'KeyK' }), 'k')).toBe(false);
    });

    it('ignores the keydown of a browser’s autofill, which has no key', () => {
        expect(isCommandShortcut(new Event('keydown') as KeyboardEvent, 'k')).toBe(false);
    });
});
