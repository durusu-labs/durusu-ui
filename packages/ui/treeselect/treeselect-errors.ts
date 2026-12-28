/** 
 * Warning for a treeselect with no accessible name. 
 * @docs-private 
 */
export function unnamedTreeselectWarning(): string {
    return (
        '[durusu-treeselect] A treeselect needs a name: put it in a durusu-field with a ' +
        '<label fieldLabel>, or set aria-label or aria-labelledby. Bind them as [aria-label], not ' +
        '[attr.aria-label], which the treeselect would overwrite.'
    );
}
