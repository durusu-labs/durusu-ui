/**
 * Warning for an offset the observer can't take.
 * @docs-private
 */
export function offsetWarning(value: unknown): string {
    return (
        `[durusu-scroll-animation] offset ignored ${JSON.stringify(value)}. It accepts pixels, ` +
        "or a length in px or %, such as 80 or '10%'."
    );
}

/**
 * Warning for a parallax rate outside -1 to 1.
 * @docs-private
 */
export function parallaxRateWarning(value: unknown): string {
    return (
        `[durusu-scroll-animation] scrollParallax rate ${JSON.stringify(value)} is held to -1…1. ` +
        '0.2 lags 20% behind the scroll; a negative rate moves against it.'
    );
}
