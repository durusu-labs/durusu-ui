/** Steps that Page Up and Page Down move a slider. */
export const SLIDER_PAGE_STEPS = 10;

/** Modifier keys, which alone don't count as keyboard use. */
const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock', 'OS']);

/** Whether a key is held with Ctrl, Alt or Meta, which makes it a shortcut of the browser. */
function isShortcut(event: KeyboardEvent): boolean {
    return event.ctrlKey || event.metaKey || event.altKey;
}

/**
 * Whether a key press is keyboard use, which shows the focus ring a press hid.
 * A modifier alone, or a shortcut such as a window switch, is not.
 */
export function isKeyboardUse(event: KeyboardEvent): boolean {
    return !MODIFIER_KEYS.has(event.key) && !isShortcut(event);
}

/**
 * Gets the value a key moves a slider to: a step for an arrow, ten for Page Up and Page Down,
 * an end for Home and End.
 * Returns `null` for any other key, and for a shortcut such as Alt and Left, which stays the browser's.
 * The value is not snapped or held within the range.
 */
export function keyedSliderValue(
    event: KeyboardEvent,
    value: number,
    min: number,
    max: number,
    step: number
): number | null {
    if (isShortcut(event)) return null;
    switch (event.key) {
        case 'ArrowUp':
        case 'ArrowRight':
            return value + step;
        case 'ArrowDown':
        case 'ArrowLeft':
            return value - step;
        case 'PageUp':
            return value + step * SLIDER_PAGE_STEPS;
        case 'PageDown':
            return value - step * SLIDER_PAGE_STEPS;
        case 'Home':
            return min;
        case 'End':
            return max;
        default:
            return null;
    }
}
