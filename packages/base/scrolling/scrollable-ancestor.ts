import { isHtmlElement } from '@durusu/base/platform';
/** Object that can be used to configure `scrollableAncestor()`. */
export interface ScrollableAncestorOptions {
    /** Axis that must scroll, `block`, `inline`, or `both` for either. Defaults to `both`. */
    readonly axis?: 'block' | 'inline' | 'both';
    /** Whether the element itself counts. Defaults to `false`. */
    readonly includeSelf?: boolean;
    /** Whether the element must have content past its edge right now. Defaults to `false`. */
    readonly overflowing?: boolean;
}

const SCROLLS = /auto|scroll|overlay/;

/** Gets the nearest ancestor whose overflow lets it scroll on the axis, or `null`. */
export function scrollableAncestor(
    element: Element | null,
    options: ScrollableAncestorOptions = {}
): HTMLElement | null {
    const { axis = 'both', includeSelf = false, overflowing = false } = options;
    let current = includeSelf ? element : element && flatParent(element);
    while (current) {
        if (isHtmlElement(current) && scrollsOn(current, axis, overflowing)) return current;
        current = flatParent(current);
    }
    return null;
}

/**
 * Gets the element an element is laid out in, 
 * through the slot it is shown in or out of its shadow root.
 */
function flatParent(element: Element): Element | null {
    return (
        element.assignedSlot ??
        element.parentElement ??
        ((element.parentNode as ShadowRoot | null)?.host || null)
    );
}

function scrollsOn(
    element: HTMLElement,
    axis: 'block' | 'inline' | 'both',
    overflowing: boolean
): boolean {
    const style = element.ownerDocument.defaultView?.getComputedStyle(element);
    if (!style) return false;
    // `overflow` is `<x> <y>`, or one value for both. It stands in for a longhand an engine leaves
    // empty.
    const [shorthandX = '', shorthandY = shorthandX] = style.overflow.trim().split(/\s+/);
    const block = SCROLLS.test(style.overflowY || shorthandY);
    const inline = SCROLLS.test(style.overflowX || shorthandX);
    const blockRoom = element.scrollHeight > element.clientHeight;
    const inlineRoom = element.scrollWidth > element.clientWidth;
    const onBlock = block && (!overflowing || blockRoom);
    const onInline = inline && (!overflowing || inlineRoom);
    if (axis === 'block') return onBlock;
    if (axis === 'inline') return onInline;
    return onBlock || onInline;
}
