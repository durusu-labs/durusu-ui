/**
 * Warning for an appearance a split button does not take, such as `text`.
 * @docs-private
 */
export function unsupportedAppearanceWarning(
    appearance: string,
    fallback: string,
    supported: readonly string[]
): string {
    return (
        `[durusu-split-button] "${appearance}" is not a split button appearance: a text pair has ` +
        `no fill or edge to join its halves. Use one of ${supported.join(', ')}; ` +
        `"${fallback}" is used instead. For a quiet action with a menu, use a text button that ` +
        'opens a menu.'
    );
}

/**
 * Warning for a split button whose value is none of its options'.
 * @docs-private
 */
export function unmatchedSplitButtonValueWarning(): string {
    return (
        '[durusu-split-button] The value matches none of the [splitButtonOption] items, so the ' +
        'first one that can be chosen is shown as the action. Set `value` to the value of an option.'
    );
}
