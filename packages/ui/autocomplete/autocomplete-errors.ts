/**
 * Returns the warning for an autocomplete input without an accessible name.
 * @docs-private
 */
export function unnamedAutocompleteWarning(): string {
    return (
        '[autocompleteTriggerFor] An autocomplete input needs a name: put it in a ' +
        'durusu-field with a <label fieldLabel>, or give the input an aria-label or ' +
        'aria-labelledby.'
    );
}
