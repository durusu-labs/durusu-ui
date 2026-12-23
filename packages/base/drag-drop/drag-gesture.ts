/** A point in client coordinates. */
export interface DragPoint {
    /** The horizontal coordinate, in pixels. */
    x: number;
    /** The vertical coordinate, in pixels. */
    y: number;
}

/** Possible reasons for a drag to end, the item was dropped, or the drag was cancelled. */
export type DragEndReason = 'drop' | 'cancel';

/** Callbacks a `DragGesture` calls as a drag goes. Every callback is optional. */
export interface DragGestureHandlers {
    /** Called when the pointer has travelled past the threshold, so a drag has started. */
    start?(point: DragPoint, event: PointerEvent): void;
    /** Called each time the pointer moves during a drag. */
    move?(point: DragPoint, event: PointerEvent): void;
    /** Called when a drag ends, whether it was dropped or cancelled. */
    end?(point: DragPoint, reason: DragEndReason, event: Event): void;
}

/** Object that can be used to configure a `DragGesture`. */
export interface DragGestureConfig extends DragGestureHandlers {
    /** Distance, in pixels, the pointer must travel before a drag starts. */
    threshold?: number | undefined;
    /** Elements a drag may start from. */
    handles?: readonly HTMLElement[] | undefined;
    /** Whether the root's own touch gestures are turned off. */
    touchAction?: boolean | undefined;
    /** Whether a press is kept from reaching an enclosing draggable element. */
    stopPropagation?: boolean | undefined;
}

const DEFAULT_THRESHOLD = 5;

/**
 * Possible phases of a gesture, which are no press, 
 * a press that has not passed the threshold, or a drag.
 */
type Phase = 'idle' | 'pending' | 'dragging';

/** The pointer side of a drag, with the press, the threshold, the moves and the release. */
export class DragGesture {
    private readonly _document: Document;
    private _phase: Phase = 'idle';
    private _pointerId: number | undefined;
    private _origin: DragPoint = { x: 0, y: 0 };
    private _captured: HTMLElement | undefined;
    /** Functions that remove the listeners added for the current press. */
    private _stops: (() => void)[] = [];
    private _disabled = false;
    /** The root's touch action before the gesture changed it, if it did. */
    private _previousTouchAction: string | undefined;

    constructor(
        private readonly _root: HTMLElement,
        private _config: DragGestureConfig
    ) {
        this._document = _root.ownerDocument;
        if (_config.touchAction !== false) {
            this._previousTouchAction = _root.style.touchAction;
            _root.style.touchAction = 'none';
        }
        _root.addEventListener('pointerdown', this._onPointerDown);
    }

    /** The point where the pointer was pressed. */
    get origin(): DragPoint {
        return { ...this._origin };
    }

    /** Whether a drag is under way. */
    get isDragging(): boolean {
        return this._phase === 'dragging';
    }

    /** Whether the gesture is disabled. */
    get disabled(): boolean {
        return this._disabled;
    }

    set disabled(value: boolean) {
        this._disabled = value;
        if (value && this._phase !== 'idle') this._finish('cancel', new Event('cancel'));
    }

    /** Changes some of the options. */
    configure(config: Partial<DragGestureConfig>): void {
        this._config = { ...this._config, ...config };
    }

    /** Cancels a press or a drag under way. */
    cancel(): void {
        if (this._phase !== 'idle') this._finish('cancel', new Event('cancel'));
    }

    /** Cancels any drag, removes every listener, and restores the root's touch action. */
    destroy(): void {
        this.cancel();
        this._root.removeEventListener('pointerdown', this._onPointerDown);
        // Only a touch action this gesture changed is restored, 
        // so that one a stylesheet set is not overwritten.
        if (this._previousTouchAction !== undefined) {
            this._root.style.touchAction = this._previousTouchAction;
        }
    }

    /** Starts following a press that may become a drag. */
    private readonly _onPointerDown = (event: PointerEvent): void => {
        if (this._disabled || this._phase !== 'idle') return;
        // Only the primary pointer and button start a drag, 
        // since a right click opens a menu, and a second finger belongs to a pinch.
        if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
        if (!this._startsFromHandle(event)) return;

        if (this._config.stopPropagation) event.stopPropagation();
        this._phase = 'pending';
        this._pointerId = event.pointerId;
        this._origin = { x: event.clientX, y: event.clientY };
        this._capture(event);
        this._listenWhilePressed();
    };

    /** Whether a press landed where a drag may start, on a handle or anywhere without one. */
    private _startsFromHandle(event: PointerEvent): boolean {
        const handles = this._config.handles;
        if (!handles?.length) return true;
        const target = event.target as Node | null;
        return handles.some(handle => handle === target || (!!target && handle.contains(target)));
    }

    /** Captures the pointer on the root, where the browser allows it. */
    private _capture(event: PointerEvent): void {
        // Not every environment has pointer capture.
        if (typeof this._root.setPointerCapture !== 'function') return;
        try {
            this._root.setPointerCapture(event.pointerId);
            this._captured = this._root;
        } catch {
            // The pointer may already be gone, in which case there is nothing to capture.
        }
    }

    /** Adds the listeners that follow a press until it ends. */
    private _listenWhilePressed(): void {
        const view = this._document.defaultView;
        const listen = (
            target: EventTarget,
            type: string,
            handler: EventListener,
            options?: AddEventListenerOptions
        ) => {
            target.addEventListener(type, handler, options);
            this._stops.push(() => target.removeEventListener(type, handler, options));
        };

        listen(this._document, 'pointermove', this._onPointerMove as EventListener);
        listen(this._document, 'pointerup', this._onPointerUp as EventListener);
        listen(this._document, 'pointercancel', this._onPointerCancel as EventListener);
        // Escape is the usual way out of a drag.
        listen(this._document, 'keydown', this._onKeydown as EventListener);
        listen(this._document, 'contextmenu', this._onAbort as EventListener);
        if (view) listen(view, 'blur', this._onAbort as EventListener);
    }

    /** Starts the drag once the threshold is passed, then reports each move. */
    private readonly _onPointerMove = (event: PointerEvent): void => {
        if (event.pointerId !== this._pointerId) return;
        const point = { x: event.clientX, y: event.clientY };

        if (this._phase === 'pending') {
            const threshold = this._config.threshold ?? DEFAULT_THRESHOLD;
            if (Math.hypot(point.x - this._origin.x, point.y - this._origin.y) < threshold) return;
            this._phase = 'dragging';
            this._config.start?.(point, event);
        }

        if (this._phase === 'dragging') {
            // This keeps the browser from selecting text or dragging an image natively.
            event.preventDefault();
            this._config.move?.(point, event);
        }
    };

    /** Drops at the point where the pointer was released. */
    private readonly _onPointerUp = (event: PointerEvent): void => {
        if (event.pointerId !== this._pointerId) return;
        this._finish('drop', event, { x: event.clientX, y: event.clientY });
    };

    /** Cancels when the browser cancels the pointer. */
    private readonly _onPointerCancel = (event: PointerEvent): void => {
        if (event.pointerId !== this._pointerId) return;
        this._finish('cancel', event);
    };

    /** Cancels on Escape. */
    private readonly _onKeydown = (event: KeyboardEvent): void => {
        if (event.key === 'Escape') this._finish('cancel', event);
    };

    /** Cancels when something takes the pointer away. */
    private readonly _onAbort = (event: Event): void => {
        this._finish('cancel', event);
    };

    /** Ends the press, removes its listeners, and reports the end if a drag was under way. */
    private _finish(reason: DragEndReason, event: Event, point?: DragPoint): void {
        const wasDragging = this._phase === 'dragging';
        const pointerId = this._pointerId;
        this._phase = 'idle';
        this._pointerId = undefined;
        for (const stop of this._stops) stop();
        this._stops = [];
        if (pointerId !== undefined) this._releaseCapture(pointerId);
        // A press that never passed the threshold was never a drag, so no end is reported.
        if (wasDragging) this._config.end?.(point ?? this._origin, reason, event);
    }

    /** Releases a captured pointer. */
    private _releaseCapture(pointerId: number): void {
        const captured = this._captured;
        this._captured = undefined;
        if (!captured || typeof captured.releasePointerCapture !== 'function') return;
        try {
            captured.releasePointerCapture(pointerId);
        } catch {
            // The browser releases the capture with the pointer, so it may be gone already.
        }
    }
}
