/** Possible directions of a sort. */
export type SortDirection = 'asc' | 'desc' | '';

/** State of a table's sort: which column is sorted, and which way. */
export interface SortState {
    /** Name of the sorted column, or `''` for none. */
    active: string;
    /** Direction of the sort. */
    direction: SortDirection;
}

/** Sort state in which nothing is sorted. Frozen, as every table shares it. */
export const NO_SORT: Readonly<SortState> = Object.freeze({ active: '', direction: '' });

/** Options for how a column is sorted, and whether it can be returned to unsorted. */
export interface SortOptions {
    /** Direction that the first press gives. Defaults to `'asc'`. */
    start?: SortDirection;
    /** Whether the cycle skips going back to unsorted. Defaults to `false`. */
    clearDisabled?: boolean;
}

/** Returns the directions a column cycles through, in order. */
export function directionCycle(
    start: SortDirection = 'asc',
    clearDisabled = false
): SortDirection[] {
    const order: SortDirection[] = start === 'desc' ? ['desc', 'asc'] : ['asc', 'desc'];
    return clearDisabled ? order : [...order, ''];
}

/** Returns the direction that follows the current one. */
export function nextDirection(
    current: SortDirection,
    { start, clearDisabled }: SortOptions = {}
): SortDirection {
    const cycle = directionCycle(start, clearDisabled);
    const next = cycle.indexOf(current) + 1;
    return cycle[next >= cycle.length ? 0 : next] ?? '';
}

/** Returns the sort state after a column's header is pressed. */
export function advanceSort(state: SortState, id: string, options: SortOptions = {}): SortState {
    if (state.active !== id) {
        return { active: id, direction: options.start === 'desc' ? 'desc' : 'asc' };
    }
    const direction = nextDirection(state.direction, options);
    return direction === '' ? { ...NO_SORT } : { active: id, direction };
}

/** Whether a column is the sorted one. */
export function isSorted(state: SortState, id: string): boolean {
    return state.active === id && state.direction !== '';
}

/** Returns the `aria-sort` of a column. An unsorted one reports `none`. */
export function ariaSortOf(state: SortState, id: string): 'ascending' | 'descending' | 'none' {
    if (!isSorted(state, id)) return 'none';
    return state.direction === 'asc' ? 'ascending' : 'descending';
}
