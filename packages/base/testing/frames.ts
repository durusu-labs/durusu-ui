/** Drives the frame mock from a test. */
export interface FrameControl {
    /** Runs `count` frames: each runs the callbacks asked for before it began. */
    run(count?: number): void;
    /** The number of callbacks waiting for the next frame. */
    pending(): number;
}

/** A window whose frame functions can be replaced. */
type FrameWindow = Pick<Window, 'requestAnimationFrame' | 'cancelAnimationFrame'>;

/** The window's own frame functions, from before the mock was installed. */
let previous: FrameWindow | undefined;

/** Callbacks waiting for the next frame, by the ID that asked for them. */
let waiting = new Map<number, FrameRequestCallback>();

let nextId = 1;

/**
 * Puts a frame queue in place of the window's `requestAnimationFrame`,
 * so that a test says when a frame passes. Forgets the callbacks of earlier tests.
 */
export function installFrameMock(view: FrameWindow = window): FrameControl {
    waiting = new Map();
    previous ??= {
        requestAnimationFrame: view.requestAnimationFrame,
        cancelAnimationFrame: view.cancelAnimationFrame
    };
    view.requestAnimationFrame = callback => {
        waiting.set(nextId, callback);
        return nextId++;
    };
    view.cancelAnimationFrame = id => {
        waiting.delete(id);
    };
    return {
        run(count = 1) {
            for (let frame = 0; frame < count; frame++) {
                const callbacks = [...waiting.values()];
                waiting.clear();
                for (const callback of callbacks) callback(0);
            }
        },
        pending: () => waiting.size
    };
}

/** Removes the frame mock, and restores the window's own frame functions. */
export function uninstallFrameMock(view: FrameWindow = window): void {
    if (!previous) return;
    view.requestAnimationFrame = previous.requestAnimationFrame;
    view.cancelAnimationFrame = previous.cancelAnimationFrame;
    previous = undefined;
    waiting = new Map();
}
