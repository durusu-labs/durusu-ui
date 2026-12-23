/** How `scrollIntoList()` moves a list to a row. */
export interface ScrollIntoListOptions {
    /**
     * Whether to centre the row, as a list does when it opens on its chosen row. By default the
     * list moves no further than needed, as it does for the arrow keys.
     */
    center?: boolean;
    /** Pixels kept clear at the list's top and bottom edges, such as its padding. */
    inset?: number;
}

/**
 * Scrolls a row into view in the list that scrolls it, and never the page or a panel around it,
 * as the browser's `scrollIntoView()` would.
 */
export function scrollIntoList(
    row: HTMLElement,
    list: HTMLElement,
    options: ScrollIntoListOptions = {}
): void {
    // The server's DOM has no layout, and nothing to scroll.
    if (typeof row.getBoundingClientRect !== 'function') return;
    const inset = options.inset ?? 0;
    // Measured from the boxes, so that it holds whichever element positions the rows.
    const top = row.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop;
    const height = row.offsetHeight;
    if (options.center) {
        list.scrollTop = top - (list.clientHeight - height) / 2;
    } else if (top < list.scrollTop + inset) {
        list.scrollTop = top - inset;
    } else if (top + height > list.scrollTop + list.clientHeight - inset) {
        list.scrollTop = top + height - list.clientHeight + inset;
    }
}
