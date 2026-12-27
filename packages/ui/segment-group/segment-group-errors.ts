/**
 * Warning for a segment group with no accessible name.
 * @docs-private
 */
export function unnamedSegmentGroupWarning(): string {
    return (
        '[durusu-segment-group] A group needs a name, which screen readers announce before its ' +
        'segments: set aria-labelledby to the id of its visible label, such as "View", or set ' +
        'aria-label.'
    );
}

/**
 * Warning for a segment with no accessible name.
 * @docs-private
 */
export function unnamedSegmentWarning(): string {
    return (
        '[durusu-segment] A segment needs a name: give it a text label, or, for an icon alone, ' +
        'set aria-label.'
    );
}

/**
 * Warning for a group whose value matches no segment.
 * @docs-private
 */
export function unmatchedSegmentValueWarning(): string {
    return (
        '[durusu-segment-group] The value matches no segment, so the first one is shown as ' +
        'chosen while the value stays as it is. A segment group always has one segment chosen: ' +
        'set its value to the value of a segment.'
    );
}

/**
 * Warning for a group with fewer than two or more than five segments.
 * @docs-private
 */
export function segmentCountWarning(count: number): string {
    return (
        `[durusu-segment-group] A group has ${String(count)} segment${count === 1 ? '' : 's'}. ` +
        'Use two to five; for more choices, use a select.'
    );
}

/**
 * Warning for a group whose name a radio outside it shares in the same form.
 * @param name Name they share.
 * @docs-private
 */
export function sharedSegmentNameWarning(name: string): string {
    return (
        `[durusu-segment-group] A radio outside this group is also named "${name}" in the same ` +
        'form. The browser keeps one selection per name, so choosing in one clears the other ' +
        'without telling it. Give each group its own name, or leave the name unset.'
    );
}

/**
 * Warning for segments of one group that share a value.
 * @docs-private
 */
export function duplicateSegmentValueWarning(): string {
    return (
        '[durusu-segment-group] Two segments have the same value, so the second can never be ' +
        'chosen. Give each segment its own value.'
    );
}
