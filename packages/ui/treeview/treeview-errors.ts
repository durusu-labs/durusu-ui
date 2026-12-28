/** 
 * Warning for a treeview with no accessible name. 
 * @docs-private 
 */
export function unnamedTreeviewWarning(): string {
    return (
        '[durusu-treeview] A treeview needs a name: set aria-label or aria-labelledby. Bind ' +
        'them as [aria-label], not [attr.aria-label], which the tree would overwrite.'
    );
}

/** 
 * Warning for a tree deeper than four levels. 
 * @docs-private 
 */
export function deepTreeviewWarning(depth: number): string {
    return (
        `[durusu-treeview] A tree is ${String(depth)} levels deep. Beyond four levels, consider ` +
        'another way to navigate, such as a page per branch with a breadcrumb.'
    );
}
