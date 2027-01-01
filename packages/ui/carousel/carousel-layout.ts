import { clamp } from '@durusu/base/utils';

/** Returns the slide indices where pages start, up to the last reachable one. */
export function pageStarts(reach: number, move: number): number[] {
    const last = Math.max(0, Math.floor(reach));
    const step = Math.max(1, Math.floor(move));
    const starts: number[] = [];
    for (let index = 0; index < last; index += step) starts.push(index);
    starts.push(last);
    return starts;
}

/** Returns the page a slide is on. */
export function pageOf(index: number, starts: readonly number[]): number {
    let page = 0;
    starts.forEach((start, pageIndex) => {
        if (start <= index) page = pageIndex;
    });
    return page;
}

/** Returns the start of the next or previous page, wrapping when `loop` is on. */
export function step(
    index: number,
    direction: 1 | -1,
    starts: readonly number[],
    loop: boolean
): number {
    if (starts.length === 0) return 0;
    const first = starts[0] ?? 0;
    const last = starts[starts.length - 1] ?? 0;
    if (direction > 0) {
        const next = starts.find(start => start > index);
        if (next != null) return next;
        return loop ? first : Math.min(index, last);
    }
    const previous = [...starts].reverse().find(start => start < index);
    if (previous != null) return previous;
    return loop ? last : Math.max(index, first);
}

/** Returns the last slide a scroll can start at. When centred, every slide can. */
export function reachOf(count: number, perView: number, centred: boolean): number {
    if (count <= 0) return 0;
    if (centred) return count - 1;
    return clamp(Math.ceil(count - perView - 1e-9), 0, count - 1);
}

/**
 * Returns the settings of the largest breakpoint at or under a width.
 * @docs-private
 */
export function atWidth<T extends object>(
    width: number,
    breakpoints: Readonly<Record<number, T>> | null | undefined
): T | null {
    if (!breakpoints) return null;
    let best: { at: number; value: T } | null = null;
    for (const [key, value] of Object.entries(breakpoints)) {
        const at = Number(key);
        if (!Number.isFinite(at) || at > width) continue;
        if (!best || at > best.at) best = { at, value };
    }
    return best?.value ?? null;
}

/** Returns the slide whose rest position is nearest `progress`. Ties go to the earlier. */
export function nearest(targets: readonly number[], progress: number): number {
    let best = 0;
    let distance = Infinity;
    targets.forEach((target, index) => {
        const gap = Math.abs(target - progress);
        if (gap < distance - 0.5) {
            best = index;
            distance = gap;
        }
    });
    return best;
}

/** Returns the page starts of a loop. */
export function loopStarts(count: number, move: number): number[] {
    const step = Math.max(1, Math.floor(move));
    const starts: number[] = [];
    for (let index = 0; index < Math.max(1, count); index += step) starts.push(index);
    return starts;
}

/** Whether there are enough slides for a loop to run without a seam. */
export function seamless(count: number, span: number, move: number, centred: boolean): boolean {
    if (count < 2) return false;
    if (centred) return count >= 2 * Math.ceil((span - 1) / 2) + move + 1;
    return count >= Math.ceil(span) + move;
}

/** Returns the number of slides between two, going one way round. */
export function distance(from: number, to: number, count: number, direction: 1 | -1): number {
    if (count <= 0) return 0;
    const forward = (((to - from) % count) + count) % count;
    return direction > 0 ? forward : (count - forward) % count;
}

/** Returns the shorter way round; forward on a tie. */
export function shorter(from: number, to: number, count: number): 1 | -1 {
    return distance(from, to, count, 1) <= distance(from, to, count, -1) ? 1 : -1;
}

/** Returns the first slide laid out so that `index` sits at `place` in the row. */
export function rotationFor(index: number, place: number, count: number): number {
    if (count <= 0) return 0;
    return (((index - place) % count) + count) % count;
}

/** Returns where a slide is laid out, counting round from `first`. */
export function placeOf(index: number, first: number, count: number): number {
    if (count <= 0) return 0;
    return (((index - first) % count) + count) % count;
}

/** Whether a slide is within `range` slides of the view. In a loop, either way round. */
export function within(
    index: number,
    current: number,
    span: number,
    count: number,
    range: number,
    loop: boolean
): boolean {
    if (count <= 0) return false;
    const reach = Math.max(1, span) - 1 + Math.max(0, range);
    if (loop) {
        return (
            distance(current, index, count, 1) <= reach ||
            distance(current, index, count, -1) <= Math.max(0, range)
        );
    }
    return index >= current - Math.max(0, range) && index <= current + reach;
}
