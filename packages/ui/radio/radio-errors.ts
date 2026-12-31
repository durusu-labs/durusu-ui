/**
 * Warning for a radio group with no accessible name.
 * @docs-private
 */
export function unnamedRadioGroupWarning(): string {
    return (
        '[durusu-radio-group] A radio group needs a name, which screen readers announce before ' +
        'its options: set aria-labelledby to the id of its visible label, such as "Delivery", ' +
        'or set aria-label.'
    );
}

/**
 * Warning for a group whose name a radio outside it shares in the same form.
 * @param name Name they share.
 * @docs-private
 */
export function sharedRadioNameWarning(name: string): string {
    return (
        `[durusu-radio-group] A radio outside this group is also named "${name}" in the same ` +
        'form. The browser keeps one selection per name, so selecting in one clears the other ' +
        'without telling it. Give each group its own name, or leave the name unset.'
    );
}

/**
 * Warning for a radio button with no accessible name.
 * @docs-private
 */
export function unnamedRadioButtonWarning(): string {
    return (
        '[durusu-radio-button] A radio button needs a name: project a label, such as "Express", ' +
        'or set aria-label or aria-labelledby. Bind them as [aria-label], not [attr.aria-label], ' +
        'which the button would overwrite.'
    );
}

/**
 * Warning for a selected button with no value in a group.
 * @docs-private
 */
export function valuelessRadioButtonWarning(): string {
    return (
        '[durusu-radio-button] A button with no [value] was selected in a group. Every button ' +
        'without one reads undefined, so all of them are now selected. Give each a value.'
    );
}

/**
 * Warning for buttons of one group that share a value.
 * @param count Number of buttons that share it.
 * @param value Value they share.
 * @docs-private
 */
export function duplicateRadioValueWarning(count: number, value: unknown): string {
    return (
        `[durusu-radio-group] ${String(count)} buttons share the value ` +
        `${JSON.stringify(value) ?? typeof value}, so all of them show as selected and none of ` +
        'them can be chosen apart. Give each a distinct value.'
    );
}
