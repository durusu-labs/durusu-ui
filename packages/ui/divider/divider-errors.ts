/**
 * Warning for a label or content in a vertical divider, which lays neither out.
 * @docs-private
 */
export function verticalContentWarning(): string {
    return (
        '[durusu-divider] A vertical divider has a [dividerLabel] or [dividerContent], which ' +
        'it does not show in its line: they sit in horizontal dividers only. Name a vertical ' +
        'divider with aria-label instead.'
    );
}

/**
 * Warning for an `aria-label` on a divider with content.
 * @docs-private
 */
export function namedContentWarning(): string {
    return (
        '[durusu-divider] A divider with [dividerContent] has an aria-label, which it drops: ' +
        'with content it is no separator, so there is nothing to name. Name the content itself.'
    );
}

/**
 * Warning for a label or content that is not a child of its divider.
 * @docs-private
 */
export function unprojectedPartWarning(): string {
    return (
        '[durusu-divider] A [dividerLabel] or [dividerContent] is not a child of its divider, ' +
        'so it is not shown. Inside an <ng-container>, give the container ' +
        'ngProjectAs="[dividerContent]" or ngProjectAs="[dividerLabel]".'
    );
}
