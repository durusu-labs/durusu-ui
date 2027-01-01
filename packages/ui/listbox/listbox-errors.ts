/**
 * Warning for a listbox with no accessible name.
 * @docs-private
 */
export function unnamedListboxWarning(): string {
    return (
        '[durusu-listbox] A listbox needs a name: put it in a durusu-field with a ' +
        '<label fieldLabel>, or set aria-label or aria-labelledby. Bind them as [aria-label], not ' +
        '[attr.aria-label], which the listbox would overwrite.'
    );
}
