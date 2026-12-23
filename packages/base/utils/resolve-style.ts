/**
 * Works a CSS value out against an element, through a property of its own that takes that kind of value, and gives the computed value: 
 * a token's `var()` and its fallback, a `calc()` or a capped `min()` come back as the browser computes them, where the element is. 
 * The element's own inline value of that property is put back. 
 * Gives `''` where there is no style to read, or the property refuses the value outright.
 *
 * With it a script reads a token where the stylesheet would, as the stylesheet writes it, 
 * with no private custom property to copy it into. A property that takes the kind of value 
 * and starts nothing by itself suits: `transition-delay` for a time, `transition-timing-function` 
 * for an easing, `flex-grow` for a number of zero or more, `padding-top` for a length, 
 * `color` for a colour.
 */
export function resolveStyle(
    element: HTMLElement | SVGElement,
    property: string,
    value: string
): string {
    const view = element.ownerDocument.defaultView;
    if (!view || typeof view.getComputedStyle !== 'function') return '';
    const style = element.style;
    const hadStyle = element.hasAttribute('style');
    const inline = style.getPropertyValue(property);
    const priority = style.getPropertyPriority(property);
    style.setProperty(property, value);
    // A value the property refuses outright gives nothing, and so the caller's fallback.
    const resolved = style.getPropertyValue(property)
        ? view.getComputedStyle(element).getPropertyValue(property)
        : '';
    style.setProperty(property, inline, priority);
    // No empty `style` attribute left behind on an element that had none.
    if (!hadStyle && !style.length) element.removeAttribute('style');
    return resolved.trim();
}
