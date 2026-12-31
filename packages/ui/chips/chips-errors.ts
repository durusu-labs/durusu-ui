/**
 * Warning for `removable` on a chip that can't show a remove button.
 * @docs-private
 */
export function unremovableChipWarning(): string {
    return (
        '[durusu-chip] This chip is an option, a button or a link, which can hold no button, so ' +
        '`removable` shows none. Use a plain chip in a chip set or a grid.'
    );
}

/**
 * Warning for a button or link chip in a listbox or grid.
 * @docs-private
 */
export function actionChipInContainerWarning(): string {
    return (
        '[durusu-chip] A button or link chip belongs on its own or in a chip set: a listbox picks ' +
        'its chips, and a grid holds entries.'
    );
}

/**
 * Error for a chip input outside a chip grid.
 * @docs-private
 */
export function missingChipGridError(): Error {
    return new Error(
        '[chipInput] The input must be inside a <durusu-chip-grid>, because it adds to that grid.'
    );
}

/**
 * Warning for a chip grid without an accessible name.
 * @docs-private
 */
export function unnamedChipGridWarning(): string {
    return (
        '[durusu-chip-grid] A chip grid needs a name: put it in a durusu-field with a ' +
        '<label fieldLabel>, or set aria-label or aria-labelledby. Bind them as [aria-label], not ' +
        '[attr.aria-label], which the grid would overwrite.'
    );
}
