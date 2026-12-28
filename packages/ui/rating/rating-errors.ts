/** 
 * Warning for a rating that takes input but has no accessible name. 
 * @docs-private 
 */
export function unnamedRatingWarning(): string {
    return (
        '[durusu-rating] A rating needs a name: set aria-label, such as "Rate this recipe", or ' +
        'aria-labelledby. Bind them as [aria-label], not [attr.aria-label], which the rating ' +
        'would overwrite.'
    );
}

/** 
 * Warning for a `max` that isn't a whole number of at least 1. 
 * @docs-private 
 */
export function ratingMaxWarning(max: unknown, used: number): string {
    return (
        `[durusu-rating] max="${String(max)}" is not a whole number of stars of at least 1: ` +
        `${String(used)} are shown.`
    );
}

/** 
 * Warning for `exact` precision on a rating that takes input. 
 * @docs-private 
 */
export function exactInputWarning(): string {
    return (
        '[durusu-rating] precision="exact" is for a read-only rating: a radio group cannot take ' +
        'every hundredth. This rating takes whole stars. Give half, or set readonly.'
    );
}
