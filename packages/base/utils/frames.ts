/**
 * Asks the window for an animation frame, and gives 0 when there are no frames, as on the server.
 */
export function requestFrame(view: Window | null | undefined, callback: () => void): number {
    if (typeof view?.requestAnimationFrame !== 'function') return 0;
    return view.requestAnimationFrame(callback);
}

/** Cancels a frame that `requestFrame` gave, and ignores 0. */
export function cancelFrame(
    view: Window | null | undefined,
    frame: number | null | undefined
): void {
    if (frame && typeof view?.cancelAnimationFrame === 'function') view.cancelAnimationFrame(frame);
}
