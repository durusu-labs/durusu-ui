/**
 * Returns the warning for an `avatarGroupOverflow` that isn't a direct child of its group.
 * @docs-private
 */
export function misplacedOverflowWarning(): string {
    return (
        '[durusu-avatar-group] avatarGroupOverflow must be a direct child of ' +
        '<durusu-avatar-group>. It is hidden, and the group draws its own "+N".'
    );
}

/**
 * Returns the warning for an `avatarGroupOverflow` labelled only by its count.
 * @docs-private
 */
export function countOnlyNameWarning(): string {
    return (
        '[durusu-avatar-group] Name the "+N" with aria-label, such as "3 more people": a ' +
        'count alone does not say what it opens.'
    );
}
