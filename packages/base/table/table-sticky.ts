// Offsets of sticky columns: running totals of the widths before them. `null` doesn't stick.

/** Offsets from the start edge, in the order the columns are shown. */
export function startOffsets(
    widths: readonly number[],
    sticky: readonly boolean[]
): (number | null)[] {
    const offsets: (number | null)[] = [];
    let running = 0;
    for (let index = 0; index < sticky.length; index++) {
        if (!sticky[index]) {
            offsets.push(null);
            continue;
        }
        offsets.push(running);
        running += widths[index] || 0;
    }
    return offsets;
}

/** Offsets from the end edge, in the order the columns are shown. */
export function endOffsets(
    widths: readonly number[],
    sticky: readonly boolean[]
): (number | null)[] {
    const offsets = Array.from<number | null>({ length: sticky.length }).fill(null);
    let running = 0;
    for (let index = sticky.length - 1; index >= 0; index--) {
        if (!sticky[index]) continue;
        offsets[index] = running;
        running += widths[index] || 0;
    }
    return offsets;
}

/** Boundary of each sticky run, which carries the divider. */
export function stickyEdges(
    sticky: readonly boolean[],
    stickyEnd: readonly boolean[]
): {
    lastStart: number;
    firstEnd: number;
} {
    return { lastStart: sticky.lastIndexOf(true), firstEnd: stickyEnd.indexOf(true) };
}
