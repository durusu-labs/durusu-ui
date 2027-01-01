/**
 * Warning for a media ratio that can't be read.
 * @docs-private
 */
export function invalidMediaRatioWarning(value: unknown): string {
    return (
        `[durusu-grid-list] mediaRatio ignored ${JSON.stringify(value)}. It accepts a ratio, ` +
        "width to height, such as '4:3', '16/9' or 1.5. The media-ratio token applies instead."
    );
}

/**
 * Warning for a tile that spans more columns than its list has.
 * @docs-private
 */
export function spanTooWideWarning(colspan: number, cols: number): string {
    return (
        `[durusu-grid-list] A tile spans ${colspan} columns of a list with ${cols}. ` +
        `It spans ${cols} instead.`
    );
}

/**
 * Warning for a tile that is both an option and a link.
 * @docs-private
 */
export function linkInSelectableWarning(): string {
    return (
        '[durusu-grid-list] A tile of a selectable list holds a gridTileLink. A tile there is ' +
        'an option that a click selects, so the link is a second target inside it. Use one or ' +
        'the other.'
    );
}
