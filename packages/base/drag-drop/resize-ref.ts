import { getDirection } from '@durusu/base/bidi';
import { clamp, Listeners } from '@durusu/base/utils';
import { DragEndReason, DragGesture } from './drag-gesture';

/** Possible axes a resize handle pulls along. */
export type ResizeAxis = 'x' | 'y';

/** Event emitted when a resize starts. */
export interface ResizeStartEvent {
    /** The resize handle. */
    source: ResizeRef;
}

/** Event emitted when a resize moves by a whole step, or ends. */
export interface ResizeEvent {
    /** The resize handle. */
    source: ResizeRef;
    /**
     * How many steps the handle has travelled from where it was grabbed: positive down, 
     * or towards the end edge across, which is the right in a left to right layout.
     */
    steps: number;
}

/** Event emitted when a resize ends. */
export interface ResizeReleaseEvent extends ResizeEvent {
    /** Whether the resize was let go or cancelled. A cancelled resize should change nothing. */
    reason: DragEndReason;
}

/** Object that can be used to configure a `ResizeRef`. */
export interface ResizeRefConfig {
    /** The axis the handle pulls along. Defaults to `'y'`. */
    axis?: ResizeAxis | undefined;
    /** The length of one step, in pixels, read when a resize starts. A grid's `cellSize()` fits. */
    step: number | (() => number);
    /** The fewest and most steps the handle may travel, read when a resize starts. */
    limits?: (() => { min: number; max: number }) | undefined;
    /** Distance, in pixels, the pointer must travel before a resize starts. Defaults to 1. */
    threshold?: number | undefined;
    /** Data to hand back in events. */
    data?: unknown;
}

/** Class of every resize handle. */
export const RESIZE_HANDLE_CLASS = 'dub-resize-handle';
/** Class of a resize handle while it is pulled. */
export const RESIZING_CLASS = 'dub-resize-handle--resizing';

/**
 * A handle that resizes something in whole steps, such as the end edge of a calendar event
 * that changes its length a time slot at a time. The handle only measures: 
 * the app changes the size.
 *
 * A handle inside a draggable element keeps its press from starting that element's drag.
 */
export class ResizeRef {
    /** Emits when a resize starts. */
    readonly started = new Listeners<ResizeStartEvent>();
    /** Emits each time the travel changes by a whole step. */
    readonly resized = new Listeners<ResizeEvent>();
    /** Emits when the resize ends, whether it was let go or cancelled. */
    readonly released = new Listeners<ResizeReleaseEvent>();

    /** Data to hand back in events. */
    data: unknown;

    private readonly _gesture: DragGesture;
    private _steps = 0;
    private _stepLength = 1;
    private _limits = { min: -Infinity, max: Infinity };
    private _sign: 1 | -1 = 1;

    constructor(
        /** The handle element. */
        readonly element: HTMLElement,
        private _config: ResizeRefConfig
    ) {
        this.data = _config.data;
        element.classList.add(RESIZE_HANDLE_CLASS);
        this._gesture = new DragGesture(element, {
            threshold: _config.threshold ?? 1,
            // A handle sits inside the thing it resizes, which is often draggable itself.
            stopPropagation: true,
            start: () => this._start(),
            move: point => this._move(point),
            end: (_point, reason) => this._end(reason)
        });
    }

    /** Whether a resize is under way. */
    get isResizing(): boolean {
        return this._gesture.isDragging;
    }

    /** How many steps the current resize has travelled. */
    get steps(): number {
        return this._steps;
    }

    /** Whether the handle is disabled. Disabling it during a resize cancels the resize. */
    get disabled(): boolean {
        return this._gesture.disabled;
    }

    set disabled(value: boolean) {
        this._gesture.disabled = value;
    }

    /** Changes some of the options. */
    withConfig(config: Partial<ResizeRefConfig>): this {
        this._config = { ...this._config, ...config };
        if ('data' in config) this.data = config.data;
        if (config.threshold !== undefined)
            this._gesture.configure({ threshold: config.threshold });
        return this;
    }

    /** Cancels a resize under way. */
    cancel(): void {
        this._gesture.cancel();
    }

    /** Cancels any resize and stops every listener. */
    destroy(): void {
        this._gesture.destroy();
        this.element.classList.remove(RESIZE_HANDLE_CLASS, RESIZING_CLASS);
        this.started.clear();
        this.resized.clear();
        this.released.clear();
    }

    private _start(): void {
        const step = this._config.step;
        const length = typeof step === 'function' ? step() : step;
        this._stepLength = Number.isFinite(length) ? Math.max(length, 1) : 1;
        this._limits = this._config.limits?.() ?? { min: -Infinity, max: Infinity };
        // Across a right to left layout, the end edge is on the left.
        this._sign = this._axis() === 'x' && getDirection(this.element) === 'rtl' ? -1 : 1;
        this._steps = 0;
        this.element.classList.add(RESIZING_CLASS);
        this.started.emit({ source: this });
    }

    private _move(point: { x: number; y: number }): void {
        const origin = this._gesture.origin;
        const travel = this._axis() === 'x' ? point.x - origin.x : point.y - origin.y;
        // Adding zero turns the negative zero that rounding gives into zero.
        const steps =
            clamp(
                Math.round((travel * this._sign) / this._stepLength),
                this._limits.min,
                this._limits.max
            ) + 0;
        if (steps === this._steps) return;
        this._steps = steps;
        this.resized.emit({ source: this, steps });
    }

    private _end(reason: DragEndReason): void {
        this.element.classList.remove(RESIZING_CLASS);
        const steps = reason === 'cancel' ? 0 : this._steps;
        this._steps = 0;
        this.released.emit({ source: this, steps, reason });
    }

    private _axis(): ResizeAxis {
        return this._config.axis ?? 'y';
    }
}
