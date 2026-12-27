/**
 * Returns the warning for an icon-only button without a label.
 * @docs-private
 */
export function iconOnlyButtonWarning(): string {
    return (
        '[durusuButton] This button is icon-only. Use durusuIconButton, which is square ' +
        'and sized for one icon.'
    );
}

/**
 * Returns the warning for `aria-disabled="false"` on a disabled or loading button.
 * @param selector Attribute selector of the button kind, such as `durusuButton`.
 * @docs-private
 */
export function contradictoryAriaDisabledWarning(selector: string): string {
    return (
        `[${selector}] aria-disabled="false" says that a disabled or loading button can be used. ` +
        'Leave aria-disabled to the button.'
    );
}
