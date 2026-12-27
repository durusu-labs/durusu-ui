/**
 * Warning for a circular progress with no accessible name.
 * @docs-private
 */
export function unnamedCircularProgressWarning(): string {
    return (
        '[durusu-circular-progress] A circular progress needs a name: set aria-label, such as ' +
        '"Loading members", or aria-labelledby. Bind them as [aria-label], not ' +
        '[attr.aria-label], which the circular progress would overwrite.'
    );
}
