/**
 * Warning for a selected index past the last tab.
 * @docs-private
 */
export function missingTabWarning(index: number, next: number): string {
    return (
        `[durusu-tab-group] There is no tab ${String(index)}: selecting tab ${String(next)}. ` +
        'Indexes count from 0.'
    );
}

/**
 * Warning for a group with fewer than two or more than seven tabs.
 * @docs-private
 */
export function tabCountWarning(count: number): string {
    return (
        `[durusu-tab-group] A group has ${String(count)} tab${count === 1 ? '' : 's'}. Use two ` +
        'to seven; for one view, use a heading, and for more, a select or a side navigation.'
    );
}

/**
 * Warning for a tab group nested in another group's tab.
 * @docs-private
 */
export function nestedTabGroupWarning(): string {
    return (
        "[durusu-tab-group] A tab group is inside another group's tab. Do not nest tab sets: " +
        'split the view with headings, or use a toggle-button group to switch inside a panel.'
    );
}
