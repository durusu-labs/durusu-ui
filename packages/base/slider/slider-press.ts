/**
 * One pointer's press on a slider.
 * It captures the pointer, ignores every other pointer until the release,
 * and keeps what was measured at the press until the page scrolls or resizes,
 * so a drag reads the layout once and still follows a track that moved under the pointer.
 */
export class SliderPress<T> {
    private _pointerId: number | null = null;
    private _measured: T | null = null;
    private _moved = false;
    private _stopListening: (() => void) | null = null;

    private _element: HTMLElement | null = null;

    /** @param _measure Reads the layout the press is measured against, such as the track's box. */
    constructor(private readonly _measure: () => T) {}

    /** Whether a press is under way. */
    get active(): boolean {
        return this._pointerId !== null;
    }

    /** Whether the pointer moved since the press. */
    get moved(): boolean {
        return this._moved;
    }

    /**
     * Starts a press with the main button, and captures its pointer on the element whose listener
     * is running. Returns `false` for another button, or while another pointer presses.
     */
    start(event: PointerEvent): boolean {
        const element = event.currentTarget;
        if (event.button !== 0 || this.active || !(element instanceof HTMLElement)) return false;
        this._element = element;
        this._pointerId = event.pointerId;
        this._moved = false;
        this._measured = null;
        // Absent in some test environments, and it throws for a pointer already released.
        try {
            element.setPointerCapture(event.pointerId);
        } catch {
            // The press still follows the events that reach the element.
        }
        const view = element.ownerDocument.defaultView;
        if (view) {
            const forget = () => (this._measured = null);
            // Captured, as a scroll of any ancestor moves the track and does not bubble.
            view.addEventListener('scroll', forget, { capture: true, passive: true });
            view.addEventListener('resize', forget, { passive: true });
            this._stopListening = () => {
                view.removeEventListener('scroll', forget, { capture: true });
                view.removeEventListener('resize', forget);
            };
        }
        return true;
    }

    /** Whether an event is from the pressing pointer. */
    owns(event: PointerEvent): boolean {
        return this._pointerId !== null && event.pointerId === this._pointerId;
    }

    /** Notes that the pressing pointer moved. */
    move(): void {
        this._moved = true;
    }

    /** Layout measured for the press, read again after a scroll or a resize. */
    measured(): T {
        return (this._measured ??= this._measure());
    }

    /** Ends the press and releases the pointer. Safe to call with no press under way. */
    end(): void {
        const pointerId = this._pointerId;
        if (pointerId === null) return;
        this._pointerId = null;
        this._measured = null;
        this._moved = false;
        this._stopListening?.();
        this._stopListening = null;
        const element = this._element;
        this._element = null;
        try {
            if (element?.hasPointerCapture(pointerId)) element.releasePointerCapture(pointerId);
        } catch {
            // Nothing to release.
        }
    }
}
