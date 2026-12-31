/**
 * Warning for a checkbox without an accessible name.
 * @docs-private
 */
export function unnamedCheckboxWarning(): string {
    return (
        '[durusu-checkbox] A checkbox needs a name: project a label, such as "Send me updates", ' +
        'or set aria-label or aria-labelledby. Bind them as [aria-label], not [attr.aria-label], ' +
        'which the checkbox would overwrite.'
    );
}
