/**
 * Warning for an appearance a button group does not take, such as `text`.
 * @docs-private
 */
export function unsupportedAppearanceWarning(
    appearance: string,
    fallback: string,
    supported: readonly string[]
): string {
    return (
        `[durusu-button-group] "${appearance}" is not a button group appearance: text buttons ` +
        `have no fill or edge to join. Use one of ${supported.join(', ')}; "${fallback}" is ` +
        'used instead. For quiet actions side by side, write text buttons without a group.'
    );
}
