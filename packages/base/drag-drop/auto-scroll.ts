import { DragPoint } from './drag-gesture';

/** The direction an auto scroll is moving along each axis, back, still, or forward. */
export interface ScrollStep {
    /** The direction along the horizontal axis. */
    x: -1 | 0 | 1;
    /** The direction along the vertical axis. */
    y: -1 | 0 | 1;
}

/** Object that can be used to configure an `AutoScroller`. */
export interface AutoScrollConfig {
    /** Share of the container's size, at each edge, where a drag starts a scroll. */
    edgeRatio?: number | undefined;
    /** Pixels scrolled per frame when the pointer is at the very edge. */
    speed?: number | undefined;
    /** Schedules the next frame. */
    schedule?: ((callback: () => void) => number) | undefined;
    /** Cancels a frame that `schedule` returned. Defaults to `cancelAnimationFrame`. */
    cancel?: ((handle: number) => void) | undefined;
}

const DEFAULT_EDGE_RATIO = 0.15;
const DEFAULT_SPEED = 12;

/** Scrolls a container while a drag is near one of its edges. */
export class AutoScroller {
    private _element: HTMLElement | null = null;
    private _step: ScrollStep = { x: 0, y: 0 };
    /** How far into the edge the pointer is along each axis, from 0 to 1. */
    private _intensity = { x: 0, y: 0 };
    private _frame: number | undefined;

    constructor(private readonly _config: AutoScrollConfig = {}) {}

    /** Whether a scroll is under way. */
    get isScrolling(): boolean {
        return this._frame !== undefined;
    }

    /** The direction being scrolled. */
    get step(): ScrollStep {
        return { ...this._step };
    }

    /** Updates the scroll for a container and a pointer position. */
    update(element: HTMLElement | null, point: DragPoint): void {
        if (!element) return this.stop();
        const rect = element.getBoundingClientRect();
        const edge = this._config.edgeRatio ?? DEFAULT_EDGE_RATIO;
        const horizontal = edgeDepth(point.x, rect.left, rect.right, edge);
        const vertical = edgeDepth(point.y, rect.top, rect.bottom, edge);

        this._element = element;
        this._step = { x: sign(horizontal), y: sign(vertical) };
        this._intensity = { x: Math.abs(horizontal), y: Math.abs(vertical) };

        if (this._step.x === 0 && this._step.y === 0) this.stop();
        else this._run();
    }

    /** Stops any scroll under way. */
    stop(): void {
        if (this._frame !== undefined) (this._config.cancel ?? cancelAnimationFrame)(this._frame);
        this._frame = undefined;
        this._step = { x: 0, y: 0 };
        this._intensity = { x: 0, y: 0 };
    }

    /** Starts scrolling one step per frame, unless a scroll is already running. */
    private _run(): void {
        if (this._frame !== undefined) return;
        const schedule = this._config.schedule ?? requestAnimationFrame;
        const tick = () => {
            this._frame = undefined;
            const element = this._element;
            if (!element || (this._step.x === 0 && this._step.y === 0)) return;
            const speed = this._config.speed ?? DEFAULT_SPEED;
            element.scrollLeft += this._step.x * speed * this._intensity.x;
            element.scrollTop += this._step.y * speed * this._intensity.y;
            this._frame = schedule(tick);
        };
        this._frame = schedule(tick);
    }
}

/** Gets how deep into an edge band a position is along one axis. */
function edgeDepth(position: number, start: number, end: number, edgeRatio: number): number {
    const length = end - start;
    if (length <= 0) return 0;
    const band = length * edgeRatio;
    if (band <= 0) return 0;
    if (position < start || position > end) return 0;
    if (position - start < band) return -(1 - (position - start) / band);
    if (end - position < band) return 1 - (end - position) / band;
    return 0;
}

/** Gets the sign of a number as a scroll direction. */
function sign(value: number): -1 | 0 | 1 {
    if (value > 0) return 1;
    if (value < 0) return -1;
    return 0;
}
