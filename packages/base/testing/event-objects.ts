/**
 * Events built the way a browser builds them, so that a test drives a component through the same
 * path a person would.
 */

/** Modifier keys held during an event. */
export interface ModifierKeys {
    /** Whether the Control key is held. */
    control?: boolean;
    /** Whether the Alt key, or Option on macOS, is held. */
    alt?: boolean;
    /** Whether the Shift key is held. */
    shift?: boolean;
    /** Whether the Meta key, Command on macOS, is held. */
    meta?: boolean;
}

/** Creates a plain event of a type. */
export function createFakeEvent(type: string, bubbles = true, cancelable = true): Event {
    return new Event(type, { bubbles, cancelable, composed: true });
}

/** Creates a mouse event at a point. */
export function createMouseEvent(
    type: string,
    clientX = 0,
    clientY = 0,
    button = 0,
    modifiers: ModifierKeys = {}
): MouseEvent {
    // No view is set, as for every event built here.
    const event = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        composed: true,
        detail: type === 'dblclick' ? 2 : 1,
        clientX,
        clientY,
        screenX: clientX,
        screenY: clientY,
        button,
        buttons: buttonsFor(button),
        ...modifierFlags(modifiers)
    });
    // The event constructor takes no page coordinates, so they are defined afterwards.
    defineEventProperty(event, 'pageX', clientX);
    defineEventProperty(event, 'pageY', clientY);
    return event;
}

/** Creates a pointer event at a point. */
export function createPointerEvent(
    type: string,
    clientX = 0,
    clientY = 0,
    options: PointerEventInit = {}
): PointerEvent {
    const init: PointerEventInit = {
        bubbles: true,
        cancelable: true,
        composed: true,
        clientX,
        clientY,
        isPrimary: true,
        pointerType: 'mouse',
        ...options
    };

    if (typeof PointerEvent === 'function') return new PointerEvent(type, init);

    const event = new MouseEvent(type, init) as PointerEvent;
    const pointer = {
        pointerId: init.pointerId ?? 1,
        pointerType: init.pointerType,
        isPrimary: init.isPrimary,
        width: init.width ?? 1,
        height: init.height ?? 1,
        pressure: init.pressure ?? 0.5
    };
    for (const [property, value] of Object.entries(pointer)) {
        defineEventProperty(event, property, value);
    }
    return event;
}

/** Creates a touch event that carries one touch at a point. */
export function createTouchEvent(type: string, pageX = 0, pageY = 0): Event {
    const event = createFakeEvent(type);
    const touch = {
        identifier: 0,
        pageX,
        pageY,
        clientX: pageX,
        clientY: pageY,
        screenX: pageX,
        screenY: pageY
    };
    const touches = [touch];
    defineEventProperty(event, 'touches', touches);
    defineEventProperty(event, 'targetTouches', touches);
    defineEventProperty(event, 'changedTouches', touches);
    return event;
}

/** Creates a keyboard event. */
export function createKeyboardEvent(
    type: string,
    key: string,
    keyCode?: number,
    modifiers: ModifierKeys = {}
): KeyboardEvent {
    // No view is set, for the reason `createMouseEvent` gives.
    const event = new KeyboardEvent(type, {
        bubbles: true,
        cancelable: true,
        composed: true,
        key,
        ...modifierFlags(modifiers)
    });
    if (keyCode !== undefined) {
        defineEventProperty(event, 'keyCode', keyCode);
        defineEventProperty(event, 'which', keyCode);
    }
    return event;
}

/**
 * Defines a property that an event constructor does not take, or one it makes read only.
 * @docs-private
 */
export function defineEventProperty(event: Event, property: string, value: unknown): void {
    Object.defineProperty(event, property, { get: () => value, configurable: true });
}

/** Converts modifier keys to the flags that the event constructors take. */
function modifierFlags(modifiers: ModifierKeys): EventModifierInit {
    return {
        ctrlKey: modifiers.control ?? false,
        altKey: modifiers.alt ?? false,
        shiftKey: modifiers.shift ?? false,
        metaKey: modifiers.meta ?? false
    };
}

/**
 * Converts a `button` number to the `buttons` bit for that button, 
 * as the browser reports it while the button is held.
 */
function buttonsFor(button: number): number {
    return [1, 4, 2, 8, 16][button] ?? 0;
}
