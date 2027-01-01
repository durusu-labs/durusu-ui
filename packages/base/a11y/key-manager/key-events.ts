/** Possible modifier keys, named as the properties of a `KeyboardEvent` that report them. */
export type ModifierKey = 'altKey' | 'shiftKey' | 'ctrlKey' | 'metaKey';

/** Every modifier key. */
export const ALL_MODIFIERS: readonly ModifierKey[] = ['altKey', 'shiftKey', 'ctrlKey', 'metaKey'];

/** Whether a key was pressed with any of the given modifiers held. */
export function hasModifierKey(event: KeyboardEvent, ...modifiers: ModifierKey[]): boolean {
    const checked = modifiers.length ? modifiers : ALL_MODIFIERS;
    return checked.some(modifier => event[modifier]);
}

/** Whether a key was pressed with no modifiers held but the allowed ones. */
export function hasOnlyModifierKeys(
    event: KeyboardEvent,
    allowed: readonly ModifierKey[]
): boolean {
    return ALL_MODIFIERS.every(modifier => !event[modifier] || allowed.includes(modifier));
}

/** Whether a key was pressed while an input method editor is composing text. */
export function isComposingEvent(event: KeyboardEvent): boolean {
    return event.isComposing || event.key === 'Process';
}

/**
 * Whether a keydown is a repeat of Enter or Space held down. A control that acts once per press
 * cancels it, as the browser clicks a button on every repeat of Enter.
 */
export function isHeldPress(event: KeyboardEvent): boolean {
    return event.repeat && (event.key === 'Enter' || event.key === ' ');
}

/**
 * Whether a keydown is an Escape that an overlay should close on.
 * An Escape that ends an inpu method composition is not one.
 */
export function isEscapeDismissal(event: KeyboardEvent): boolean {
    return (
        event.key === 'Escape' &&
        !event.defaultPrevented &&
        !hasModifierKey(event) &&
        !isComposingEvent(event)
    );
}

/**
 * Whether a keydown is Ctrl or ⌘ with a key, which nothing has handled yet.
 * On a keyboard layout with no Latin letters, the key in the letter's place counts.
 */
export function isCommandShortcut(event: KeyboardEvent, shortcut: string): boolean {
    // The keydown that a browser's autofill sends has no key.
    const key = (event.key as string | undefined)?.toLowerCase();
    if (!key || event.defaultPrevented || !(event.ctrlKey || event.metaKey)) return false;
    if (event.altKey || event.shiftKey) return false;
    return (
        key === shortcut.toLowerCase() ||
        (key.charCodeAt(0) > 127 && event.code === `Key${shortcut.toUpperCase()}`)
    );
}
