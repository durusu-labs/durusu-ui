/**
 * Warning for an `aria-label` on a skeleton, which is never read.
 * @docs-private
 */
export function namedSkeletonWarning(): string {
    return (
        '[durusu-skeleton] A skeleton has an aria-label, which is never read: a skeleton is ' +
        'hidden from assistive technology. Put it in a <durusu-skeleton-group label="…">, which ' +
        'says what is loading.'
    );
}

/**
 * Warning for a negative width, height or stroke width.
 * @docs-private
 */
export function negativeLengthWarning(input: string, value: string): string {
    return `[durusu-skeleton] ${input}="${value}" is negative, so it is dropped.`;
}

/**
 * Warning for `lines` on a skeleton that is not text.
 * @docs-private
 */
export function linesShapeWarning(): string {
    return (
        '[durusu-skeleton] A skeleton has lines but is not text: lines are for shape="text" ' +
        'only, so they are ignored.'
    );
}

/**
 * Warning for fewer than one line.
 * @docs-private
 */
export function linesCountWarning(lines: number): string {
    return `[durusu-skeleton] lines="${String(lines)}" is below 1: drawing one line.`;
}

/**
 * Warning for a stroke width on a skeleton that is not a ring.
 * @docs-private
 */
export function strokeWidthShapeWarning(): string {
    return (
        '[durusu-skeleton] A skeleton has a strokeWidth but is not a ring: strokeWidth is for ' +
        'shape="ring" only, so it is ignored.'
    );
}

/**
 * Warning for a height on text, a circle or a ring.
 * @docs-private
 */
export function heightShapeWarning(shape: string): string {
    return (
        `[durusu-skeleton] A skeleton with shape="${shape}" has a height, which is ignored: ` +
        (shape === 'text'
            ? 'text is as tall as its lines; set lines instead.'
            : `a ${shape} is as tall as it is wide; set width instead.`)
    );
}
