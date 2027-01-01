/**
 * Returns the warning for minimum sizes that add up to more than 100%.
 * @param total Sum of the minimums, in percent.
 * @docs-private
 */
export function impossibleMinimumsWarning(total: number): string {
    return (
        `[durusu-splitter] The panes' minimum sizes add up to ${Math.round(total)}% of the room, ` +
        'more than there is. The panes get as near to them as they can.'
    );
}

/**
 * Returns the warning for `setSizes()` given the wrong number of sizes.
 * @param expected Number of panes.
 * @param given Number of sizes passed in.
 * @docs-private
 */
export function sizeCountWarning(expected: number, given: number): string {
    return (
        `[durusu-splitter] setSizes() takes one size for each pane, ${expected}, not ${given}. ` +
        'Nothing changed.'
    );
}
