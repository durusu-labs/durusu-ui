/**
 * Returns the warning for an icon badge without a label.
 * @docs-private
 */
export function unnamedIconBadgeWarning(): string {
    return (
        '[durusu-badge] An icon badge with no text has no name. Give it an aria-label, ' +
        'such as "Verified", or a screen reader announces nothing.'
    );
}

/**
 * Returns the warning for a `durusuBadge` on an element that draws none of its children.
 * @docs-private
 */
export function childlessBadgeHostWarning(tag: string): string {
    return (
        `[durusuBadge] A <${tag}> does not draw the elements inside it, so its badge never ` +
        'shows. Wrap it in an element and put durusuBadge on that.'
    );
}

/**
 * Returns the error for a `durusuBadge` on a node that isn't an element.
 * @docs-private
 */
export function badgeHostNotElementError(): Error {
    return Error(
        '[durusuBadge] durusuBadge must be on an element. An <ng-container> renders as a ' +
            'comment and cannot hold a badge.'
    );
}
