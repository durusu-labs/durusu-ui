/**
 * Warning for a radial slider with no accessible name.
 * @docs-private
 */
export function unnamedRadialSliderWarning(): string {
    return (
        '[durusu-radial-slider] A radial slider needs a name: set label, aria-label or aria-labelledby. Bind them ' +
        'as [aria-label], not [attr.aria-label], which the radial slider would move off the host.'
    );
}
