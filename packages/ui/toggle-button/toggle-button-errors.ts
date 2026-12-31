/**
 * Warning for a toggle group with no accessible name.
 * @docs-private
 */
export function unnamedToggleGroupWarning(): string {
    return (
        '[durusu-toggle-group] A group needs a name, which screen readers announce before ' +
        'its options: set aria-labelledby to the id of its visible label, such as "View", or ' +
        'set aria-label.'
    );
}

/**
 * Warning for a toggle button with no accessible name.
 * @docs-private
 */
export function unnamedToggleButtonWarning(): string {
    return (
        '[durusuToggleButton] A toggle needs a name: give it a text label, or, for an icon ' +
        'alone, set aria-label or aria-labelledby.'
    );
}

/**
 * Warning for a toggle with no value, pressed in a group.
 * @docs-private
 */
export function valuelessToggleButtonWarning(): string {
    return (
        '[durusuToggleButton] A toggle with no [value] was pressed in a group. Every toggle ' +
        'without one reads undefined, so all of them are selected together. Give each a value.'
    );
}

/**
 * Warning for `checked` set on a toggle in a group.
 * @docs-private
 */
export function groupedCheckedWarning(): string {
    return "[durusuToggleButton] `checked` does nothing in a group. Set the group's value instead.";
}

/**
 * Warning for a group with fewer than two or more than five toggles.
 * @docs-private
 */
export function toggleButtonCountWarning(count: number): string {
    return (
        `[durusu-toggle-group] A group has ${String(count)} toggle` +
        `${count === 1 ? '' : 's'}. Use two to five; for more options, use a select, and for ` +
        'one setting on its own, a standalone toggle.'
    );
}
