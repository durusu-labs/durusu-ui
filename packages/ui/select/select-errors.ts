/** 
 * Warning for a select with no accessible name. 
 * @docs-private 
 */
export function unnamedSelectWarning(): string {
    return (
        '[durusu-select] A select needs a name: put it in a durusu-field with a ' +
        '<label fieldLabel>, or set aria-label or aria-labelledby. Bind them as [aria-label], not ' +
        '[attr.aria-label], which the select would overwrite.'
    );
}
