import { dispatchPointerEvent } from './dispatch-events';

/** Pointer gestures for tests, dispatched where a gesture in progress listens. */

/** Presses on an element. */
export function pressOn(element: Element, init: PointerEventInit = {}): PointerEvent {
    return dispatchPointer(element, 'pointerdown', init);
}

/** Moves the pointer to a point, on the document. */
export function movePointerTo(init: PointerEventInit = {}): PointerEvent {
    return dispatchPointer(document, 'pointermove', init);
}

/** Releases the pointer at a point, on the document. */
export function releasePointer(init: PointerEventInit = {}): PointerEvent {
    return dispatchPointer(document, 'pointerup', init);
}

/** Sends a pointer event whose pointer has the id 1 unless `init` gives another. */
function dispatchPointer(target: Node, type: string, init: PointerEventInit): PointerEvent {
    return dispatchPointerEvent(target, type, init.clientX, init.clientY, {
        pointerId: 1,
        ...init
    });
}
