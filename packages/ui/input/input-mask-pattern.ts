/** A place in a mask that takes one typed character. */
interface MaskSlot {
    /** The characters the place takes. */
    readonly accepts: RegExp;
    /** Whether a letter is written in upper case. */
    readonly uppercase: boolean;
}

/** 
 * A mask, read into its places. 
 * @docs-private 
 */
export interface Mask {
    /** Every place in order: a character of the mask's own, or a slot for a typed one. */
    readonly parts: readonly (string | MaskSlot)[];
    /** The slots alone, in order. */
    readonly slots: readonly MaskSlot[];
    /** Index in `parts` of each slot. */
    readonly slotParts: readonly number[];
}

/** 
 * Text shown through a mask. 
 * @docs-private 
 */
export interface MaskedText {
    /** The text, with the mask's own characters. */
    readonly value: string;
    /** The typed characters alone. */
    readonly chars: readonly string[];
    /** Offset in `value` of each typed character. */
    readonly starts: readonly number[];
}

/** An edit to masked text, as the text before it, what was put in, and the text after it. */
interface MaskEdit {
    /** Length of the text kept before the edit. */
    readonly head: number;
    /** Length of the text kept after the edit. */
    readonly tail: number;
    /** The text put in. */
    readonly inserted: string;
}

const DIGIT = /^\d$/;
const LETTER = /^\p{L}$/u;
const LETTER_OR_DIGIT = /^[\p{L}\d]$/u;

/** The characters of a mask that stand for a typed one. */
const SLOTS: ReadonlyMap<string, MaskSlot> = new Map([
    ['0', { accepts: DIGIT, uppercase: false }],
    ['a', { accepts: LETTER, uppercase: false }],
    ['A', { accepts: LETTER, uppercase: true }],
    ['*', { accepts: LETTER_OR_DIGIT, uppercase: false }]
]);

/** The character that makes the next one the mask's own, such as `\0` for a zero. */
const ESCAPE = '\\';

/** Reads a mask into its places. @docs-private */
export function parseMask(mask: string): Mask {
    const parts: (string | MaskSlot)[] = [];
    const slots: MaskSlot[] = [];
    const slotParts: number[] = [];
    let escaped = false;
    for (const char of mask) {
        if (!escaped && char === ESCAPE) {
            escaped = true;
            continue;
        }
        const slot = escaped ? undefined : SLOTS.get(char);
        if (slot) {
            slotParts.push(parts.length);
            slots.push(slot);
        }
        parts.push(slot ?? char);
        escaped = false;
    }
    return { parts, slots, slotParts };
}

/**
 * Whether every slot of a mask takes a digit.
 * @docs-private
 */
export function takesDigitsOnly(mask: Mask): boolean {
    return mask.slots.length > 0 && mask.slots.every(slot => slot.accepts === DIGIT);
}

/** Gets the character a slot keeps for a typed one, or `null` when it refuses it. */
function accept(slot: MaskSlot, char: string): string | null {
    if (!slot.accepts.test(char)) return null;
    if (!slot.uppercase) return char;
    const upper = char.toUpperCase();
    // A letter with no single capital, such as ß, stays as typed.
    return upper.length === char.length ? upper : char;
}

/**
 * Reads the typed characters out of text, whether or not it carries the mask's own characters.
 * A character the next slot refuses is dropped.
 * @param fromSlot Index of the slot the text starts at. Defaults to the first.
 * @docs-private
 */
export function readMasked(mask: Mask, text: string, fromSlot = 0): string[] {
    const { parts, slotParts } = mask;
    const chars: string[] = [];
    let at = fromSlot === 0 ? 0 : (slotParts[fromSlot - 1] ?? parts.length) + 1;
    // Whether the text left out one of the mask's characters since the last slot.
    // From then on, a character the next slot takes is a typed one,
    // as the `1` of `123` is under `+1 000`.
    let leftOut = false;
    for (const char of text) {
        let own = false;
        for (let part = parts[at]; typeof part === 'string'; part = parts[at]) {
            const typed = leftOut && accept(nextSlot(mask, at), char) !== null;
            at++;
            if (part === char && !typed) {
                own = true;
                break;
            }
            leftOut = true;
        }
        if (own) continue;
        const slot = parts[at];
        if (slot === undefined) break;
        const accepted = accept(slot as MaskSlot, char);
        if (accepted === null) continue;
        chars.push(accepted);
        at++;
        leftOut = false;
    }
    return chars;
}

/** Gets the first slot after a part, or one that refuses everything when there is none. */
function nextSlot(mask: Mask, part: number): MaskSlot {
    const index = mask.slotParts.findIndex(slotPart => slotPart > part);
    return mask.slots[index] ?? NO_SLOT;
}

const NO_SLOT: MaskSlot = { accepts: /^(?!)/, uppercase: false };

/** Keeps the typed characters that suit their slots, in order, as far as the mask has slots. */
function fit(mask: Mask, chars: readonly string[]): string[] {
    const fitted: string[] = [];
    for (const char of chars) {
        const slot = mask.slots[fitted.length];
        if (!slot) break;
        const accepted = accept(slot, char);
        if (accepted !== null) fitted.push(accepted);
    }
    return fitted;
}

/**
 * Writes typed characters through a mask. The mask's own characters are written up to
 * the last typed one, and to the mask's end once every slot is filled.
 * Nothing typed is empty text.
 * @docs-private
 */
export function renderMasked(mask: Mask, typed: readonly string[]): MaskedText {
    const chars = fit(mask, typed);
    const starts: number[] = [];
    let value = '';
    let own = '';
    for (const part of mask.parts) {
        if (typeof part === 'string') {
            own += part;
            continue;
        }
        const char = chars[starts.length];
        if (char === undefined) return { value, chars, starts };
        value += own;
        own = '';
        starts.push(value.length);
        value += char;
    }
    return { value: chars.length > 0 ? value + own : '', chars, starts };
}

/** Finds the edit that turned masked text into what the element now holds, around its caret. */
function findEdit(before: string, after: string, caret: number): MaskEdit | null {
    const tail = after.length - caret;
    if (tail > before.length || before.slice(before.length - tail) !== after.slice(caret)) {
        return null;
    }
    const limit = Math.min(caret, before.length - tail);
    let head = 0;
    while (head < limit && before[head] === after[head]) head++;
    return { head, tail, inserted: after.slice(head, caret) };
}

/**
 * Works out masked text after the user's edit, and how many typed characters the caret follows.
 * @param before The masked text before the edit.
 * @param after The element's text after it.
 * @param caret The caret's offset in `after`.
 * @param forward Whether the edit deleted forward, as the Delete key does.
 * @docs-private
 */
export function editMasked(
    mask: Mask,
    before: MaskedText,
    after: string,
    caret: number,
    forward: boolean
): { readonly text: MaskedText; readonly caretChars: number } {
    const edit = findEdit(before.value, after, caret);
    if (!edit) {
        // The whole text changed, as on autofill.
        return {
            text: renderMasked(mask, readMasked(mask, after)),
            caretChars: readMasked(mask, after.slice(0, caret)).length
        };
    }
    const tailStart = before.value.length - edit.tail;
    const kept = before.chars.filter((_, index) => (before.starts[index] ?? 0) < edit.head);
    const rest = before.chars.filter((_, index) => (before.starts[index] ?? 0) >= tailStart);
    // A full mask takes no more, as an input at its `maxlength` doesn't.
    const room = mask.slots.length - kept.length - rest.length;
    const inserted = readMasked(mask, edit.inserted, kept.length).slice(0, room);
    const removedOwnOnly =
        edit.inserted === '' &&
        tailStart > edit.head &&
        kept.length + rest.length === before.chars.length;
    // Deleting only the mask's own characters deletes the typed one beyond them instead.
    if (removedOwnOnly) {
        if (forward) rest.shift();
        else kept.pop();
    }
    return {
        text: renderMasked(mask, [...kept, ...inserted, ...rest]),
        caretChars: kept.length + inserted.length
    };
}

/** 
 * Gets the caret's offset after a number of typed characters. 
 * @docs-private 
 */
export function caretOffset(text: MaskedText, caretChars: number): number {
    if (caretChars >= text.chars.length) return text.value.length;
    if (caretChars <= 0) return text.starts[0] ?? 0;
    const last = caretChars - 1;
    return (text.starts[last] ?? 0) + (text.chars[last] ?? '').length;
}

/**
 * Writes text through a mask, as an input with the mask shows it.
 * @param mask The mask, such as `'(000) 000-0000'`.
 * @param text Text that holds the characters, with or without the mask's own.
 */
export function maskText(mask: string, text: string): string {
    const parsed = parseMask(mask);
    return parsed.slots.length > 0 ? renderMasked(parsed, readMasked(parsed, text)).value : text;
}

/**
 * Takes the mask's own characters out of text, leaving the typed ones.
 * @param mask The mask, such as `'(000) 000-0000'`.
 * @param text The masked text.
 */
export function unmaskText(mask: string, text: string): string {
    const parsed = parseMask(mask);
    return parsed.slots.length > 0 ? readMasked(parsed, text).join('') : text;
}

/**
 * Whether text fills every slot of a mask.
 * @param mask The mask, such as `'(000) 000-0000'`.
 * @param text The text, with or without the mask's own characters.
 */
export function isMaskComplete(mask: string, text: string): boolean {
    const parsed = parseMask(mask);
    return readMasked(parsed, text).length === parsed.slots.length;
}
