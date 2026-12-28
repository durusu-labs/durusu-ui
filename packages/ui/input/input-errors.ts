/** 
 * Error for `durusuInput` on an input type that isn't a text field. 
 * @docs-private 
 */
export function unsupportedTypeError(type: string): Error {
    return Error(
        `[durusuInput] An input of type="${type}" is not a text field. Use durusuInput on text ` +
            'inputs and textareas, and the matching Durusu control for this type.'
    );
}

/** 
 * Warning for a password toggle on an input that isn't a password. 
 * @docs-private 
 */
export function notAPasswordWarning(type: string): string {
    return (
        `[inputPasswordToggle] The input is type="${type}". A password toggle shows a ` +
        'type="password" input as text, so give it one.'
    );
}

/** 
 * Error for `inputMask` on an input type whose caret can't be placed. 
 * @docs-private 
 */
export function unmaskableTypeError(type: string): Error {
    return Error(
        `[inputMask] An input of type="${type}" can't be masked, since a script can't place its ` +
            'caret. Use a text, tel, search, url or password input.'
    );
}

/** Warning for a mask that takes no typed character. 
 * @docs-private 
 */
export function maskWithoutSlotsWarning(mask: string): string {
    return (
        `[inputMask] The mask "${mask}" has no slot, so the input is not masked. Write 0 for a ` +
        'digit, a or A for a letter, and * for either.'
    );
}
