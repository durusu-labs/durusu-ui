import { clamp } from '@durusu/base/utils';

/**
 * Bounds of a pane, in percent of the splitter's current size.
 * @docs-private
 */
export interface PaneBounds {
    readonly min: number;
    readonly max: number;
    readonly collapsedSize: number;
    readonly collapsible: boolean;
}

/** Pane sizes along with their collapsed state. */
export interface LayoutState {
    readonly sizes: readonly number[];
    /** Size each collapsed pane had before collapsing. */
    readonly restore: readonly number[];
    readonly collapsed: readonly boolean[];
}

const EPSILON = 1e-6;

/** How close to 100 the sizes have to add up to count as filling the room. */
const TOLERANCE = 1e-4;

function sum(values: readonly number[]): number {
    return values.reduce((total, value) => total + value, 0);
}

/**
 * Brings the sizes to a total of 100 within each pane's bounds, leaving `fixed` panes untouched.
 * Growing is proportional to size and shrinking to available room,
 * so ratios are kept and no pane drops under its minimum.
 */
export function normalize(
    sizes: readonly number[],
    bounds: readonly PaneBounds[],
    fixed: readonly boolean[]
): number[] {
    const result = sizes.map((size, index) => {
        const bound = bounds[index];
        if (!bound || fixed[index]) return size;
        return clamp(size, bound.min, bound.max);
    });
    for (let pass = 0; pass <= result.length; pass++) {
        const difference = 100 - sum(result);
        if (Math.abs(difference) < EPSILON) break;
        const grow = difference > 0;
        const available = result.map((size, index) => {
            const bound = bounds[index];
            if (!bound || fixed[index]) return 0;
            return Math.max(0, grow ? bound.max - size : size - bound.min);
        });
        const weights = available.map((room, index) =>
            room < EPSILON ? 0 : grow ? Math.max(result[index] ?? 0, EPSILON) : room
        );
        const totalWeight = sum(weights);
        if (totalWeight < EPSILON) break;
        for (let index = 0; index < result.length; index++) {
            const weight = weights[index] ?? 0;
            if (weight === 0) continue;
            const change = Math.min(
                Math.abs(difference) * (weight / totalWeight),
                available[index] ?? 0
            );
            result[index] = (result[index] ?? 0) + (grow ? change : -change);
        }
    }
    return result;
}

/** Same as `normalize`, but also keeps the `preferred` panes unless that makes 100 impossible. */
export function normalizePreferring(
    sizes: readonly number[],
    bounds: readonly PaneBounds[],
    fixed: readonly boolean[],
    preferred: readonly boolean[]
): number[] {
    const clamped = sizes.map((size, index) => {
        const bound = bounds[index];
        return preferred[index] && !fixed[index] && bound
            ? clamp(size, bound.min, bound.max)
            : size;
    });
    const result = normalize(
        clamped,
        bounds,
        fixed.map((isFixed, index) => isFixed || preferred[index] === true)
    );
    return Math.abs(100 - sum(result)) < EPSILON ? result : normalize(sizes, bounds, fixed);
}

/** Gets the initial sizes, splitting the leftover room equally between panes without a size. */
export function initialSizes(
    requested: readonly (number | null)[],
    bounds: readonly PaneBounds[]
): number[] {
    const paneCount = requested.length;
    if (paneCount === 0) return [];
    const requestedSizes = requested.filter((size): size is number => size != null);
    const leftover = Math.max(0, 100 - sum(requestedSizes));
    const unsizedCount = paneCount - requestedSizes.length;
    const share = unsizedCount > 0 ? leftover / unsizedCount : 0;
    const sizes = requested.map(size => size ?? share);
    return normalizePreferring(
        sizes,
        bounds,
        requested.map(() => false),
        requested.map(size => size != null)
    );
}

/** Gets the nearest open pane to `index`, looking after it first. */
export function neighbour(collapsed: readonly boolean[], index: number): number {
    for (let next = index + 1; next < collapsed.length; next++) if (!collapsed[next]) return next;
    for (let next = index - 1; next >= 0; next--) if (!collapsed[next]) return next;
    return -1;
}

/**
 * Collapses a pane, giving its room to its neighbour.
 * Does nothing for the last open pane or when the others can't take the room.
 */
export function collapsePane(
    state: LayoutState,
    index: number,
    bounds: readonly PaneBounds[]
): LayoutState {
    const bound = bounds[index];
    const size = state.sizes[index];
    if (!bound?.collapsible || size == null || state.collapsed[index]) return state;
    const neighbourIndex = neighbour(state.collapsed, index);
    if (neighbourIndex < 0) return state;

    const sizes = [...state.sizes];
    const restore = [...state.restore];
    const collapsed = [...state.collapsed];
    restore[index] = size;
    sizes[index] = bound.collapsedSize;
    sizes[neighbourIndex] = (sizes[neighbourIndex] ?? 0) + size - bound.collapsedSize;
    collapsed[index] = true;
    const settled = normalize(sizes, bounds, collapsed);
    // Refuse if collapsing would leave a gap.
    if (Math.abs(sum(settled) - 100) > TOLERANCE && Math.abs(sum(state.sizes) - 100) <= TOLERANCE) {
        return state;
    }
    return { sizes: settled, restore, collapsed };
}

/** Expands a collapsed pane to its previous size, taking room from its neighbour first. */
export function expandPane(
    state: LayoutState,
    index: number,
    bounds: readonly PaneBounds[]
): LayoutState {
    const bound = bounds[index];
    const size = state.sizes[index];
    if (!bound || size == null || !state.collapsed[index]) return state;

    const sizes = [...state.sizes];
    const collapsed = [...state.collapsed];
    collapsed[index] = false;
    const targetSize = clamp(state.restore[index] ?? bound.min, bound.min, bound.max);
    const neighbourIndex = neighbour(collapsed, index);
    const neighbourBound = bounds[neighbourIndex];
    if (neighbourIndex >= 0 && neighbourBound) {
        const neighbourSize = sizes[neighbourIndex] ?? 0;
        const taken = clamp(targetSize - size, 0, neighbourSize - neighbourBound.min);
        sizes[neighbourIndex] = neighbourSize - taken;
    }
    sizes[index] = targetSize;
    const preferred = collapsed.map((_, paneIndex) => paneIndex === index);
    return {
        sizes: normalizePreferring(sizes, bounds, collapsed, preferred),
        restore: state.restore,
        collapsed
    };
}

/**
 * Resolves the size of one pane next to a moving gutter.
 * Below its minimum, a collapsible pane snaps shut or open when dragged,
 * and stops at its minimum when moved by key.
 */
function settle(
    proposedSize: number,
    startSize: number,
    wasCollapsed: boolean,
    bound: PaneBounds,
    snap: boolean
): number {
    if (proposedSize >= bound.min || !bound.collapsible) {
        return clamp(proposedSize, bound.min, bound.max);
    }
    if (snap) {
        return proposedSize < (bound.min + bound.collapsedSize) / 2
            ? bound.collapsedSize
            : bound.min;
    }
    if (wasCollapsed) return proposedSize > startSize ? bound.min : bound.collapsedSize;
    return bound.min;
}

/** Whether a pane counts as collapsed at a size. A pane dragged down to a rail stays open. */
function isCollapsed(size: number, wasCollapsed: boolean, bound: PaneBounds): boolean {
    if (!bound.collapsible || Math.abs(size - bound.collapsedSize) > EPSILON) return false;
    return wasCollapsed || bound.collapsedSize < bound.min - EPSILON;
}

/** Whether a size is within a pane's bounds or equal to its collapsed size. */
function fits(size: number, bound: PaneBounds): boolean {
    if (bound.collapsible && Math.abs(size - bound.collapsedSize) < EPSILON) return true;
    return size >= bound.min - EPSILON && size <= bound.max + EPSILON;
}

/**
 * Moves the gutter after pane `gutter` by `delta` percent.
 * Returns the same state if nothing moved, or `null` if the gutter can't move.
 */
export function resizePair(
    state: LayoutState,
    gutter: number,
    delta: number,
    bounds: readonly PaneBounds[],
    snap: boolean
): LayoutState | null {
    const before = gutter;
    const after = gutter + 1;
    const beforeStart = state.sizes[before];
    const afterStart = state.sizes[after];
    const beforeBound = bounds[before];
    const afterBound = bounds[after];
    if (beforeStart == null || afterStart == null || !beforeBound || !afterBound) return null;
    const beforeWasCollapsed = state.collapsed[before] === true;
    const afterWasCollapsed = state.collapsed[after] === true;
    const pairTotal = beforeStart + afterStart;

    // Settle each side twice so each respects the bounds left by the other.
    const beforeFirstPass = settle(
        beforeStart + delta,
        beforeStart,
        beforeWasCollapsed,
        beforeBound,
        snap
    );
    const afterFirstPass = settle(
        pairTotal - beforeFirstPass,
        afterStart,
        afterWasCollapsed,
        afterBound,
        snap
    );
    const beforeSize = settle(
        pairTotal - afterFirstPass,
        beforeStart,
        beforeWasCollapsed,
        beforeBound,
        snap
    );
    const afterSize = pairTotal - beforeSize;
    if (!fits(beforeSize, beforeBound) || !fits(afterSize, afterBound)) return null;
    if (Math.abs(beforeSize - beforeStart) < EPSILON) return state;

    const sizes = [...state.sizes];
    const restore = [...state.restore];
    const collapsed = [...state.collapsed];
    sizes[before] = beforeSize;
    sizes[after] = afterSize;
    collapsed[before] = isCollapsed(beforeSize, beforeWasCollapsed, beforeBound);
    collapsed[after] = isCollapsed(afterSize, afterWasCollapsed, afterBound);
    if (collapsed[before] && !beforeWasCollapsed) restore[before] = beforeStart;
    if (collapsed[after] && !afterWasCollapsed) restore[after] = afterStart;

    const filled =
        Math.abs(sum(sizes) - 100) <= TOLERANCE
            ? sizes
            : normalizePreferring(
                  sizes,
                  bounds,
                  collapsed,
                  sizes.map((_, index) => index === before || index === after)
              );
    // Don't snap shut if it would leave a gap; stop at the minimum instead.
    if (Math.abs(sum(filled) - 100) > TOLERANCE && snap) {
        const snappedShut =
            (collapsed[before] && !beforeWasCollapsed) || (collapsed[after] && !afterWasCollapsed);
        if (snappedShut) return resizePair(state, gutter, delta, bounds, false);
    }
    return { sizes: filled, restore, collapsed };
}

/**
 * Moves a gutter like `resizePair`, then pushes any leftover movement into the panes beyond the
 * neighbour, nearest first. Never collapses a pane by pushing.
 */
export function resizeAcross(
    state: LayoutState,
    gutter: number,
    delta: number,
    bounds: readonly PaneBounds[],
    snap: boolean
): LayoutState | null {
    const paired = resizePair(state, gutter, delta, bounds, snap);
    if (!paired) return paired;
    // A move that collapsed or expanded a pane doesn't push any further.
    const collapseChanged = paired.collapsed.some(
        (collapsed, index) => collapsed !== state.collapsed[index]
    );
    if (collapseChanged) return paired;
    const growing = delta > 0 ? gutter : gutter + 1;
    const growingBound = bounds[growing];
    const growingSize = paired.sizes[growing];
    if (!growingBound || growingSize == null || paired.collapsed[growing]) return paired;
    const moved = Math.abs((paired.sizes[gutter] ?? 0) - (state.sizes[gutter] ?? 0));
    let remaining = Math.min(Math.abs(delta) - moved, growingBound.max - growingSize);
    if (remaining < EPSILON) return paired;
    const farPanes: number[] = [];
    if (delta > 0) {
        for (let index = gutter + 2; index < paired.sizes.length; index++) farPanes.push(index);
    } else {
        for (let index = gutter - 1; index >= 0; index--) farPanes.push(index);
    }
    const sizes = [...paired.sizes];
    for (const index of farPanes) {
        const bound = bounds[index];
        const size = sizes[index];
        if (remaining < EPSILON) break;
        if (!bound || size == null || paired.collapsed[index]) continue;
        const given = Math.min(remaining, Math.max(0, size - bound.min));
        sizes[index] = size - given;
        sizes[growing] = (sizes[growing] ?? 0) + given;
        remaining -= given;
    }
    return sizes.every((size, index) => size === paired.sizes[index])
        ? paired
        : { ...paired, sizes };
}
