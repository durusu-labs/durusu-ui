/**
 * Possible causes of focus, which are an interaction, a call in code, 
 * or `null` when focus has left.
 */
export type FocusOrigin = 'touch' | 'mouse' | 'keyboard' | 'program' | null;

/** Class that shows the focus ring on an element whatever the browser's `:focus-visible` says. */
export const FORCED_FOCUS_CLASS = 'dub-focus-forced';

/** Focuses an element and shows its focus ring until it loses focus. */
export function focusWithIndicator(element: HTMLElement, options?: FocusOptions): void {
    element.focus(options);
    if (element.ownerDocument.activeElement !== element) return;
    if (element.classList.contains(FORCED_FOCUS_CLASS)) return;
    element.classList.add(FORCED_FOCUS_CLASS);
    element.addEventListener('blur', () => element.classList.remove(FORCED_FOCUS_CLASS), {
        once: true
    });
}

/** Focuses an element, showing its focus ring when the origin is the keyboard. */
export function focusVia(element: HTMLElement, origin: FocusOrigin, options?: FocusOptions): void {
    if (origin === 'keyboard') focusWithIndicator(element, options);
    else element.focus(options);
}

/** Whether a `focusout` takes focus out of a container, rather than to another element in it. */
export function isFocusLeaving(event: FocusEvent, container: Element): boolean {
    const nextFocusTarget = event.relatedTarget as Node | null;
    return !nextFocusTarget || !container.contains(nextFocusTarget);
}

/**
 * Whether focus has nowhere to be, as on the body or inside an element that is leaving the page.
 */
export function isFocusStranded(
    document: Document,
    ...leaving: readonly (Element | null | undefined)[]
): boolean {
    const active = document.activeElement;
    return (
        active === null ||
        active === document.body ||
        leaving.some(element => !!element?.contains(active))
    );
}
