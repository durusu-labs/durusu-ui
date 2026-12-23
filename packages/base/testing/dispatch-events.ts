import {
    ModifierKeys,
    createFakeEvent,
    createKeyboardEvent,
    createMouseEvent,
    createPointerEvent,
    createTouchEvent
} from './event-objects';

/** Sends an event and returns it, so that a test can check what listeners did with it. */
export function dispatchEventOn<T extends Event>(target: Node | Window, event: T): T {
    target.dispatchEvent(event);
    return event;
}

/** Sends a plain event of a type. */
export function dispatchFakeEvent(target: Node | Window, type: string, bubbles = true): Event {
    return dispatchEventOn(target, createFakeEvent(type, bubbles));
}

/** Sends a mouse event at a point. */
export function dispatchMouseEvent(
    target: Node,
    type: string,
    clientX = 0,
    clientY = 0,
    button = 0,
    modifiers: ModifierKeys = {}
): MouseEvent {
    return dispatchEventOn(target, createMouseEvent(type, clientX, clientY, button, modifiers));
}

/** Sends a pointer event at a point. */
export function dispatchPointerEvent(
    target: Node,
    type: string,
    clientX = 0,
    clientY = 0,
    options: PointerEventInit = {}
): PointerEvent {
    return dispatchEventOn(target, createPointerEvent(type, clientX, clientY, options));
}

/** Sends a touch event that carries one touch at a point. */
export function dispatchTouchEvent(target: Node, type: string, pageX = 0, pageY = 0): Event {
    return dispatchEventOn(target, createTouchEvent(type, pageX, pageY));
}

/** Sends a keyboard event. */
export function dispatchKeyboardEvent(
    target: Node,
    type: string,
    key: string,
    keyCode?: number,
    modifiers: ModifierKeys = {}
): KeyboardEvent {
    return dispatchEventOn(target, createKeyboardEvent(type, key, keyCode, modifiers));
}

/** Makes an element's `focus()` and `blur()` fire their events in a headless DOM. */
export function patchElementFocus(element: HTMLElement): void {
    element.focus = () => dispatchFakeEvent(element, 'focus', false);
    element.blur = () => dispatchFakeEvent(element, 'blur', false);
}

/** Types text into an input or a textarea, one character at a time, as a person would. */
export function typeInElement(
    element: HTMLInputElement | HTMLTextAreaElement,
    text: string,
    modifiers: ModifierKeys = {}
): void {
    element.focus();
    for (const character of text) {
        dispatchKeyboardEvent(element, 'keydown', character, undefined, modifiers);
        element.value += character;
        dispatchFakeEvent(element, 'input');
        dispatchKeyboardEvent(element, 'keyup', character, undefined, modifiers);
    }
}

/** Empties an input or a textarea and reports the change, then types `text` into it. */
export function clearAndType(
    element: HTMLInputElement | HTMLTextAreaElement,
    text = '',
    modifiers: ModifierKeys = {}
): void {
    element.value = '';
    dispatchFakeEvent(element, 'input');
    if (text) typeInElement(element, text, modifiers);
}
