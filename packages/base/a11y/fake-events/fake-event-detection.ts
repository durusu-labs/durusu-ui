/** Whether a `mousedown` was dispatched by a screen reader rather than a mouse. */
export function isFakeMousedownFromScreenReader(event: MouseEvent): boolean {
    if (event.buttons === 0) return true;
    return event.detail === 0 && event.offsetX === 0 && event.offsetY === 0;
}
