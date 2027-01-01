import { afterRenderEffect, ModelSignal, Signal, untracked } from '@angular/core';

/** What an overlay's two-way `open` is bound to. */
export interface OpenBinding {
    /** The two-way input. */
    readonly open: ModelSignal<boolean>;

    /** Whether the overlay shows, from the start of its open to the start of its close. */
    readonly shown: Signal<boolean>;

    /** Whether the overlay still waits to show what it was asked for. Defaults to never. */
    readonly waiting?: Signal<boolean>;

    /** Opens the overlay. It may refuse, as a disabled one does. */
    show(): void;

    /** Closes the overlay. */
    hide(): void;
}

/**
 * Keeps a two-way `open` and an overlay that opens by other means in step. An open that the
 * overlay refuses sets `open` back to `false`. Call it in an injection context.
 */
export function bindOpen({ open, shown, waiting, show, hide }: OpenBinding): void {
    let last = false;
    // Whether `show()` was called for an overlay that has yet to show.
    let asked = false;
    // After a render, when the element an overlay is placed against is laid out.
    afterRenderEffect(() => {
        const wanted = open();
        const now = shown();
        const pending = waiting?.() ?? false;
        untracked(() => {
            if (now !== last) {
                // The overlay moved: a press, Escape, or the call below.
                last = now;
                asked = false;
                open.set(now);
            } else if (wanted && !now) {
                if (!asked) show();
                asked = shown() || (waiting?.() ?? pending);
                if (!asked) open.set(false);
            } else if (!wanted && (now || asked)) {
                asked = false;
                hide();
            }
        });
    });
}
