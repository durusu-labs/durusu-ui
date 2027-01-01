/** Event emitted when the user moves to another page or changes the page size. */
export interface PageEvent {
    /** The page now shown, from 0. */
    readonly pageIndex: number;
    /** The page shown before. */
    readonly previousPageIndex: number;
    /** Items per page. */
    readonly pageSize: number;
    /** Items in all. */
    readonly length: number;
}

/** Where the user is, all counted from 1. */
export interface PageRange {
    /** The first item shown; 0 with no items. */
    readonly first: number;
    /** The last item shown. */
    readonly last: number;
    /** Items in all. */
    readonly length: number;
    /** The page shown. */
    readonly page: number;
    /** Pages in all; 0 with no items. */
    readonly pageCount: number;
}

/** A slot in the row of page buttons: a page, from 0, or a gap for those left out. */
export type PageWindowItem = number | 'start-gap' | 'end-gap';

/** Returns `start` to `end` inclusive, or nothing when `end` is before `start`. */
function span(start: number, end: number): number[] {
    return Array.from({ length: Math.max(end - start + 1, 0) }, (_, i) => start + i);
}

/**
 * Returns the sibling and boundary counts that fit `slots`, dropping siblings first.
 * @docs-private
 */
export function fitWindow(siblings: number, boundaries: number, slots: number): [number, number] {
    const width = (siblingCount: number, boundaryCount: number) =>
        2 * siblingCount + 2 * boundaryCount + 3;
    let siblingCount = siblings;
    let boundaryCount = boundaries;
    while (siblingCount > 0 && width(siblingCount, boundaryCount) > slots) siblingCount--;
    while (boundaryCount > 0 && width(siblingCount, boundaryCount) > slots) boundaryCount--;
    return [siblingCount, boundaryCount];
}

/**
 * Returns the page buttons to draw, always the same number, with gaps for pages left out.
 * @docs-private
 */
export function pageWindow(
    pageCount: number,
    pageIndex: number,
    siblings: number,
    boundaries: number
): PageWindowItem[] {
    if (pageCount <= 0) return [];
    // Worked from 1, as people count pages.
    const page = pageIndex + 1;
    const startPages = span(1, Math.min(boundaries, pageCount));
    const endPages = span(Math.max(pageCount - boundaries + 1, boundaries + 1), pageCount);
    const siblingsStart = Math.max(
        Math.min(page - siblings, pageCount - boundaries - siblings * 2 - 1),
        boundaries + 2
    );
    const siblingsEnd = Math.min(
        Math.max(page + siblings, boundaries + siblings * 2 + 2),
        pageCount - boundaries - 1
    );

    const items: (number | 'start-gap' | 'end-gap')[] = [...startPages];
    if (siblingsStart > boundaries + 2) items.push('start-gap');
    else if (boundaries + 1 < pageCount - boundaries) items.push(boundaries + 1);
    items.push(...span(siblingsStart, siblingsEnd));
    if (siblingsEnd < pageCount - boundaries - 1) items.push('end-gap');
    else if (pageCount - boundaries > boundaries) items.push(pageCount - boundaries);
    items.push(...endPages);

    return items.map(item => (typeof item === 'number' ? item - 1 : item));
}
