/** Clones an element for use as a drag preview or placeholder. */
export function cloneForDrag(element: HTMLElement): HTMLElement {
    const clone = element.cloneNode(true) as HTMLElement;

    // Two elements with the same id break `for`, `aria-labelledby` 
    // and anything else that looks an element up by id.
    clone.removeAttribute('id');
    for (const descendant of clone.querySelectorAll('[id]')) descendant.removeAttribute('id');

    copyLiveState(element, clone, 'canvas', copyCanvas);
    copyLiveState(element, clone, 'input, textarea, select', copyFormControl);
    if (matchesSelector(element, 'canvas')) {
        copyCanvas(element as HTMLCanvasElement, clone as HTMLCanvasElement);
    }
    if (matchesSelector(element, 'input, textarea, select')) {
        copyFormControl(element as HTMLInputElement, clone as HTMLInputElement);
    }
    return clone;
}

/** Whether an element matches a selector, for DOMs whose elements may lack `matches`. */
function matchesSelector(element: HTMLElement, selector: string): boolean {
    return typeof element.matches === 'function' && element.matches(selector);
}

/** Copies state from the source's descendants to the clone's that match a selector. */
function copyLiveState<T extends Element>(
    source: HTMLElement,
    clone: HTMLElement,
    selector: string,
    copy: (from: T, to: T) => void
): void {
    const originals = source.querySelectorAll<T>(selector);
    if (!originals.length) return;
    const copies = clone.querySelectorAll<T>(selector);
    for (let index = 0; index < originals.length; index++) {
        const from = originals[index];
        const to = copies[index];
        if (from && to) copy(from, to);
    }
}

/** Copies what is drawn on one canvas onto another. */
function copyCanvas(from: HTMLCanvasElement, to: HTMLCanvasElement): void {
    // An empty canvas has nothing to copy, and some environments report asking for its context as
    // an error.
    if (!from.width || !from.height) return;
    try {
        // Asking for the context throws where canvas is not supported.
        const context = typeof to.getContext === 'function' ? to.getContext('2d') : null;
        context?.drawImage(from, 0, 0);
    } catch {
        // The copy is left blank.
    }
}

/** Number of radio groups renamed so far, which keeps each clone's group name unique. */
let cloneCount = 0;

/** Copies a form control's value, and gives a cloned radio button a group of its own. */
function copyFormControl(
    from: Element & { value: string },
    to: Element & { value: string; name: string; type: string }
): void {
    // Setting the value of a file input throws.
    if (to.type !== 'file') to.value = from.value;
    // A clone in the original's radio group would uncheck the original as soon as it entered the
    // document.
    if (to.type === 'radio' && to.name) to.name = `dub-clone-${to.name}-${cloneCount++}`;
}
