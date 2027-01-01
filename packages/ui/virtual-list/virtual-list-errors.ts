/**
 * Warning for an unreadable item size.
 * @docs-private
 */
export function itemSizeWarning(size: unknown, fallback: string): string {
    return (
        `[durusu-virtual-list] itemSize is ${JSON.stringify(size)}: give every row's size along ` +
        `the list, more than 0, in pixels or rem, such as 40 or '2.5rem'. Using ${fallback}.`
    );
}

/**
 * Warning for a list taller than browsers can scroll.
 * @docs-private
 */
export function oversizedListWarning(size: number): string {
    return (
        `[durusu-virtual-list] The list is ${Math.round(size)}px along its axis: browsers stop ` +
        'near 16,000,000px, so the rows past it cannot be reached. Load fewer rows, or page them.'
    );
}

/**
 * Warning for an unsupported role.
 * @docs-private
 */
export function unknownRoleWarning(role: string, known: readonly string[]): string {
    return `[durusu-virtual-list] role "${role}" ignored. It takes one of ${known.join(', ')}.`;
}
