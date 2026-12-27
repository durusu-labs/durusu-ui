/** `Node.TEXT_NODE`, inlined so no global `Node` is needed. */
const TEXT_NODE = 3;

/** Selector for icons among an element's children. */
const ICON_SELECTOR = 'svg, img, .duc-icon';

/**
 * Whether an element shows a single icon and no text, ignoring hidden children and `ignore`.
 * @docs-private
 */
export function showsIconOnly(element: Element, ignore?: string): boolean {
    let icons = 0;
    for (const node of Array.from(element.childNodes)) {
        if (node.nodeType === TEXT_NODE) {
            if (node.textContent?.trim()) return false;
        } else if (node instanceof Element) {
            if (ignore && node.matches(ignore)) continue;
            if (node.matches(ICON_SELECTOR)) icons++;
            else if (node.getAttribute('aria-hidden') !== 'true') return false;
        }
    }
    return icons === 1;
}
