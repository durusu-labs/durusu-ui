/** A box in client coordinates, as `getBoundingClientRect()` gives it. */
export type ClientBox = Pick<
    DOMRectReadOnly,
    'left' | 'top' | 'right' | 'bottom' | 'width' | 'height'
>;

const NO_BOX: ClientBox = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };

/**
 * Measures an element in client coordinates. On the server, whose elements have no layout and no
 * `getBoundingClientRect`, it is an empty box at the origin, so queries made at render still work.
 * @docs-private
 */
export function clientBoxOf(element: Element): ClientBox {
    return typeof element.getBoundingClientRect === 'function'
        ? element.getBoundingClientRect()
        : NO_BOX;
}
