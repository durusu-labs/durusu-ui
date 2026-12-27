/**
 * Warning for a `minRange` wider than the whole track.
 * @docs-private
 */
export function sliderMinRangeWarning(minRange: number, span: number): string {
    return (
        `[durusu-slider] minRange="${String(minRange)}" is wider than the whole range, ` +
        `${String(span)}, so the whole range is used: give a minRange from 0 up to max - min.`
    );
}

/**
 * Warning for a thumb with no accessible name.
 * @docs-private
 */
export function unnamedSliderWarning(range: boolean): string {
    return range
        ? '[durusu-slider] A range needs a name for each thumb: set startLabel and endLabel, ' +
              'such as "Minimum price" and "Maximum price".'
        : '[durusu-slider] A slider needs a name: set aria-label or aria-labelledby. Bind them ' +
              'as [aria-label], not [attr.aria-label], which the slider would move off the host.';
}

/**
 * Warning for marks outside `min` to `max`.
 * @docs-private
 */
export function marksOffTrackWarning(values: readonly number[], min: number, max: number): string {
    return (
        `[durusu-slider] ${values.length === 1 ? 'A mark is' : 'Marks are'} off the track and ` +
        `not drawn: ${values.join(', ')}. Give marks from ${String(min)} to ${String(max)}.`
    );
}
