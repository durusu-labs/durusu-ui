/** Wheel distance, in pixels, that makes one step: a notch of a mouse wheel. */
const STEP_DISTANCE = 100;

/** Pause, in milliseconds, after which a wheel event starts a new gesture. */
const GESTURE_PAUSE = 150;

/** Pixels in a line and in a page, for wheels that report those. */
const LINE_HEIGHT = 100 / 3;
const PAGE_HEIGHT = 800;

/**
 * Turns wheel events into whole steps. A notch of a mouse wheel is one step,
 * as is the first event after a pause, however small.
 * A trackpad's stream of small events adds up to a step per notch's distance, rather than a step each.
 */
export class WheelStepper {
    private _distance = 0;
    private _lastTime = -Infinity;

    /**
     * Gets the steps a wheel event makes: positive up or to the right,
     * `0` while its distance is still adding up.
     */
    steps(event: WheelEvent): number {
        const unit = event.deltaMode === 1 ? LINE_HEIGHT : event.deltaMode === 2 ? PAGE_HEIGHT : 1;
        // Up raises, as an arrow up does. A sideways wheel raises to the right.
        const delta = (event.deltaY ? -event.deltaY : event.deltaX) * unit;
        if (!delta || !Number.isFinite(delta)) return 0;
        const paused = event.timeStamp - this._lastTime > GESTURE_PAUSE;
        const turned = Math.sign(delta) !== Math.sign(this._distance);
        this._lastTime = event.timeStamp;
        if (paused || turned) {
            // The first event of a gesture steps at once, and what it travelled is spent.
            this._distance = Math.sign(delta) * Number.MIN_VALUE;
            return Math.sign(delta) * Math.max(1, Math.trunc(Math.abs(delta) / STEP_DISTANCE));
        }
        this._distance += delta;
        // Adding 0 turns -0 into 0.
        const steps = Math.trunc(this._distance / STEP_DISTANCE) + 0;
        this._distance -= steps * STEP_DISTANCE;
        // Keeps the gesture's direction when the distance lands on a whole step.
        if (this._distance === 0) this._distance = Math.sign(delta) * Number.MIN_VALUE;
        return steps;
    }
}
