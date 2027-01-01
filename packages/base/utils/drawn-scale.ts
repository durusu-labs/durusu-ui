/**
 * Gets how many screen pixels one of an element's own pixels takes along an axis.
 * It isn't 1 under a scaled ancestor, where `getBoundingClientRect()` and pointer events are in
 * screen pixels, and scroll offsets and CSS lengths are not. It is 1 where the element has no size.
 * @param rect The element's own rectangle, for a caller that has read it.
 */
export function drawnScale(
    element: HTMLElement,
    vertical: boolean,
    rect: DOMRect = element.getBoundingClientRect()
): number {
    const drawn = vertical ? rect.height : rect.width;
    const laid = vertical ? element.offsetHeight : element.offsetWidth;
    return drawn > 0 && laid > 0 ? drawn / laid : 1;
}
