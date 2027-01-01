/**
 * Warning for a toolbar with no accessible name.
 * @docs-private
 */
export function unnamedToolbarWarning(): string {
    return (
        '[durusu-toolbar] A toolbar has no name. Give it a [toolbarTitle], an aria-label or ' +
        'aria-labelledby, as "Formatting" or "Table actions", so that a screen reader says ' +
        'what it is for.'
    );
}

/**
 * Warning for a `[toolbarItem]` that holds a field.
 * @docs-private
 */
export function fieldItemWarning(): string {
    return (
        '[durusu-toolbar] A [toolbarItem] holds a field, which a menu cannot hold, so it never ' +
        'collapses. Leave [toolbarItem] off a search field or any other input: give the bar ' +
        'room for it instead.'
    );
}

/**
 * Warning for a toolbar with more than one filled button.
 * @docs-private
 */
export function filledButtonsWarning(count: number): string {
    return (
        `[durusu-toolbar] A toolbar has ${count} filled buttons. It takes at most one, its ` +
        'primary action, placed last. Make the others text or icon buttons.'
    );
}
