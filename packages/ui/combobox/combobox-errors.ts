/** 
 * Warning for a combobox without an accessible name. 
 * @docs-private 
 */
export function unnamedComboboxWarning(): string {
    return (
        '[durusu-combobox] A combobox needs a name: put it in a durusu-field with a ' +
        '<label fieldLabel>, or set aria-label or aria-labelledby. Bind them as [aria-label], not ' +
        '[attr.aria-label], which the combobox would overwrite.'
    );
}
