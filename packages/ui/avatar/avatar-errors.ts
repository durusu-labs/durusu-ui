/**
 * Returns the warning for an unlabelled avatar that is a control's only content.
 * @docs-private
 */
export function unnamedControlWarning(): string {
    return (
        '[durusu-avatar] This avatar is decorative, and the control it sits in has no other ' +
        'name. Name the control with aria-label, such as "Account, Ada Lovelace", or give it ' +
        'visible text.'
    );
}
