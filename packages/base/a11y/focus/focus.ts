import { isHeldPress } from '../key-manager/key-events';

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

/**
 * Moves focus for the user, as into a surface that opens and back out of one that closes.
 * The page does not scroll, and a key held since before the move does not press the element it finds.
 * Returns whether the element took focus.
 */
export function moveFocus(element: HTMLElement): boolean {
    const document = element.ownerDocument;
    element.focus({ preventScroll: true });
    document.addEventListener('keydown', ignoreHeldKey, true);
    document.addEventListener('keyup', ignoreHeldKey, true);
    return document.activeElement === element;
}

/** Stops the presses a held key repeats, until it is let go or another key is pressed. */
function ignoreHeldKey(this: Document, event: KeyboardEvent): void {
    if (event.type === 'keydown' && event.repeat) {
        if (isHeldPress(event)) event.preventDefault();
        return;
    }
    this.removeEventListener('keydown', ignoreHeldKey, true);
    this.removeEventListener('keyup', ignoreHeldKey, true);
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

/**
 * Watches for focus that a render takes from a container, by removing or moving the element that had
 * it, and returns a function that says whether this one did. Call that in an effect or after the
 * render, and give focus a new place. A user who leaves the container isn't focus lost.
 */
export function trackLostFocus(container: HTMLElement): () => boolean {
    const document = container.ownerDocument;
    let held = false;
    const settle = () => (held = container.contains(document.activeElement));
    container.addEventListener('focusin', () => (held = true));
    // Some browsers say the user left when a render takes the element, and some say nothing. A
    // render ends before a microtask runs, so what is held until then tells the two apart.
    container.addEventListener('focusout', () => queueMicrotask(settle));
    return () => {
        if (!held || !isFocusStranded(document)) return false;
        queueMicrotask(settle);
        return true;
    };
}
