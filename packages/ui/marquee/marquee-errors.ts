/**
 * Warning for a marquee with no content template.
 * @docs-private
 */
export function missingContentWarning(): string {
    return (
        '[durusu-marquee] A marquee has no content, so it shows nothing. Put its items in an ' +
        '<ng-template marqueeContent>, which the marquee repeats to fill its row.'
    );
}
