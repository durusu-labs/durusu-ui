/**
 * Works out the `var()` in a CSS value from the custom properties set inline on an element 
 * or its ancestors, as a browser would: jsdom works out none. 
 * A reference that nothing sets takes its fallback, 
 * and one without a fallback is left as written.
 *
 * With it, a spec stands in for `resolveTime` and `resolveEasing` from
 * `@durusu/base/motion`, so that a component's tokens are read as in a browser.
 */
export function resolveCssVars(element: Element, value: string): string {
    const reference = /^var\(\s*(--[\w-]+)\s*(?:,\s*([\s\S]*))?\)$/.exec(value.trim());
    const name = reference?.[1];
    if (!reference || !name) return value;
    for (let at: Element | null = element; at; at = at.parentElement) {
        const own = at instanceof HTMLElement ? at.style.getPropertyValue(name).trim() : '';
        if (own) return resolveCssVars(element, own);
    }
    const fallback = reference[2];
    return fallback === undefined ? value : resolveCssVars(element, fallback);
}
