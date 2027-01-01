/**
 * Warning for an item that is not a direct child of a timeline.
 * @docs-private
 */
export function orphanItemWarning(): string {
    return (
        '[durusu-timeline] A durusu-timeline-item is outside a durusu-timeline, or not its ' +
        "direct child. A list item needs its list, and it shares the list's grid: put it " +
        'directly inside <durusu-timeline>.'
    );
}

/**
 * Warning for a marker that can't be projected into the marker slot.
 * @docs-private
 */
export function unprojectedMarkerWarning(): string {
    return (
        '[durusu-timeline] A [timelineMarker] is not a direct child of its ' +
        'durusu-timeline-item, so it is not shown in the marker. Inside an <ng-container>, ' +
        'give the container ngProjectAs="[timelineMarker]".'
    );
}
