import { Listeners } from '@durusu/base/utils';
import { cloneForDrag } from './clone-node';
import { DragEndReason, DragGesture, DragPoint } from './drag-gesture';
import { DropContainerRef } from './drop-container-ref';

/** Possible axes a drag may travel along, only across, only up and down, or either. */
export type DragAxis = 'x' | 'y' | 'free';

/** A translation, in pixels. */
export interface DragVector {
    /** The horizontal translation. */
    x: number;
    /** The vertical translation. */
    y: number;
}

/** Event emitted when a drag starts or moves. */
export interface DragRefEvent {
    /** The item being dragged. */
    source: DragRef;
    /** Where the pointer is. */
    point: DragPoint;
}

/** Event emitted when a drag ends. */
export interface DragReleaseEvent extends DragRefEvent {
    /** Whether the item was dropped or the drag was cancelled. */
    reason: DragEndReason;
}

/** Object that can be used to configure a `DragRef`. */
export interface DragRefConfig {
    /** Elements a drag may start from. */
    handles?: readonly HTMLElement[] | undefined;
    /** The axis the drag may travel along. Defaults to `'free'`. */
    axis?: DragAxis | undefined;
    /** Element whose box a freely dragged element is kept inside. */
    boundary?: HTMLElement | null | undefined;
    /** Distance, in pixels, the pointer must travel before a drag starts. */
    threshold?: number | undefined;
    /** Whether this item is inside another draggable element, so that only this one drags. */
    nested?: boolean | undefined;
    /** Whether the root's own touch gestures are turned off. */
    touchAction?: boolean | undefined;
    /**
     * Whether a drag outside a container lifts a preview that follows the pointer, 
     * and leaves the root where it is, rather than moving the root itself. 
     * A `DropGridRef` reads the drop from the pointer, so its items float.
     */
    floating?: boolean | undefined;
    /** Creates the element that follows the pointer. Defaults to a clone of the root. */
    preview?: ((source: HTMLElement) => HTMLElement) | undefined;
    /** Creates the element that holds the item's place. Defaults to a clone of the root. */
    placeholder?: ((source: HTMLElement) => HTMLElement) | undefined;
    /** Data to hand back in drop events. */
    data?: unknown;
}

/** Class of every draggable element. */
export const DRAG_CLASS = 'dub-drag';
/** Class of a draggable element while it is being dragged. */
export const DRAGGING_CLASS = 'dub-drag--dragging';
/** Class of the element that follows the pointer. */
export const DRAG_PREVIEW_CLASS = 'dub-drag__preview';
/** Class of the element that holds a dragged item's place. */
export const DRAG_PLACEHOLDER_CLASS = 'dub-drag__placeholder';

/** A draggable element. */
export class DragRef {
    /** Emits when a drag starts. */
    readonly started = new Listeners<DragRefEvent>();
    /** Emits each time the pointer moves during a drag. */
    readonly moved = new Listeners<DragRefEvent>();
    /** Emits when a drag ends, whether it was dropped or cancelled. */
    readonly released = new Listeners<DragReleaseEvent>();

    /** The container this item belongs to, if any. */
    container: DropContainerRef | null = null;

    /** Data to hand back in drop events. */
    data: unknown;

    private readonly _gesture: DragGesture;
    private _origin: DragPoint = { x: 0, y: 0 };
    /** The translation of a freely dragged element. */
    private _free: DragVector = { x: 0, y: 0 };
    /** The translation of a freely dragged element when the current drag started. */
    private _freeAtStart: DragVector = { x: 0, y: 0 };
    private _previewElement: HTMLElement | undefined;
    private _placeholderElement: HTMLElement | undefined;
    /** The root's `display` before it was hidden for the drag. */
    private _previousDisplay = '';
    /** The root's box when the drag started. */
    private _rootRect: DOMRect | undefined;

    constructor(
        /** The draggable element. */
        readonly rootElement: HTMLElement,
        private _config: DragRefConfig = {}
    ) {
        this.data = _config.data;
        rootElement.classList.add(DRAG_CLASS);
        this._gesture = new DragGesture(rootElement, {
            threshold: _config.threshold,
            handles: _config.handles,
            stopPropagation: _config.nested,
            touchAction: _config.touchAction,
            start: point => this._start(point),
            move: point => this._move(point),
            end: (point, reason) => this._end(point, reason)
        });
    }

    /** Whether a drag is under way. */
    get isDragging(): boolean {
        return this._gesture.isDragging;
    }

    /** Whether the item is disabled. Disabling it during a drag cancels the drag. */
    get disabled(): boolean {
        return this._gesture.disabled;
    }

    set disabled(value: boolean) {
        this._gesture.disabled = value;
    }

    /** Where the pointer was pressed to start the current drag, or the last one. */
    get origin(): DragPoint {
        return { ...this._origin };
    }

    /** The root's box when the current drag started, while a drag is under way. */
    get rootRect(): DOMRect | undefined {
        return this._rootRect;
    }

    /** The element following the pointer, during a drag in a container or a floating drag. */
    get previewElement(): HTMLElement | undefined {
        return this._previewElement;
    }

    /** The element holding the item's place, during a drag in a container. */
    get placeholderElement(): HTMLElement | undefined {
        return this._placeholderElement;
    }

    /** Changes some of the options. */
    withConfig(config: DragRefConfig): this {
        this._config = { ...this._config, ...config };
        this.data = this._config.data ?? this.data;
        this._gesture.configure({
            threshold: this._config.threshold,
            handles: this._config.handles,
            stopPropagation: this._config.nested
        });
        return this;
    }

    /** Gets the translation of a freely dragged element. */
    getFreePosition(): DragVector {
        return { ...this._free };
    }

    /** Sets the translation of a freely dragged element, as a drag would. */
    setFreePosition(position: DragVector): void {
        this._free = { ...position };
        if (!this.container) this._applyTransform(this.rootElement, this._free);
    }

    /** Cancels a drag under way, so that nothing is dropped. */
    cancel(): void {
        this._gesture.cancel();
    }

    /** Cancels any drag, removes the preview and placeholder, and stops every listener. */
    destroy(): void {
        this._gesture.destroy();
        this.container?.forget(this);
        this._cleanUpDragArtifacts();
        this.rootElement.classList.remove(DRAG_CLASS);
        this.started.clear();
        this.moved.clear();
        this.released.clear();
    }

    /** Starts a drag, in a container, puts the placeholder in and the preview on the page. */
    private _start(point: DragPoint): void {
        // The travel is measured from where the element was pressed, not from this first move.
        this._origin = this._gesture.origin;
        this._freeAtStart = { ...this._free };
        this._rootRect = this.rootElement.getBoundingClientRect();
        this.rootElement.classList.add(DRAGGING_CLASS);

        if (this.container) {
            this._previewElement = this._buildPreview();
            this._placeholderElement = this._buildPlaceholder();
            this.rootElement.parentNode?.insertBefore(this._placeholderElement, this.rootElement);
            this._previousDisplay = this.rootElement.style.display;
            this.rootElement.style.display = 'none';
            this.rootElement.ownerDocument.body.appendChild(this._previewElement);
            this._positionPreview(point);
            this.container.start(this);
        } else if (this._config.floating) {
            this._previewElement = this._buildPreview();
            this.rootElement.ownerDocument.body.appendChild(this._previewElement);
            this._positionPreview(point);
        }

        this.started.emit({ source: this, point });
    }

    /** Moves the preview, or the element itself when it is not in a container. */
    private _move(point: DragPoint): void {
        const delta = this._constrain({ x: point.x - this._origin.x, y: point.y - this._origin.y });

        if (this.container) {
            this._positionPreview({ x: this._origin.x + delta.x, y: this._origin.y + delta.y });
            this.container.move(this, point);
        } else if (this._config.floating) {
            this._positionPreview({ x: this._origin.x + delta.x, y: this._origin.y + delta.y });
        } else {
            this._free = { x: this._freeAtStart.x + delta.x, y: this._freeAtStart.y + delta.y };
            this._applyTransform(this.rootElement, this._free);
        }

        this.moved.emit({ source: this, point });
    }

    /** Ends a drag, and puts the page back as it was. */
    private _end(point: DragPoint, reason: DragEndReason): void {
        this.rootElement.classList.remove(DRAGGING_CLASS);
        const container = this.container;

        if (container) {
            // The container decides where the item lands, then the DOM is put back as it was.
            container.finish(this, point, reason);
        } else if (reason === 'cancel' && !this._config.floating) {
            this._free = { ...this._freeAtStart };
            this._applyTransform(this.rootElement, this._free);
        }

        this._cleanUpDragArtifacts();
        this.released.emit({ source: this, point, reason });
    }

    /** Shows the root again, and removes the preview and the placeholder. */
    private _cleanUpDragArtifacts(): void {
        if (this._placeholderElement) {
            this._placeholderElement.remove();
            this._placeholderElement = undefined;
            this.rootElement.style.display = this._previousDisplay;
        }
        this._previewElement?.remove();
        this._previewElement = undefined;
        this._rootRect = undefined;
    }

    /** Creates the preview, fixed in place so that it can follow the pointer. */
    private _buildPreview(): HTMLElement {
        const custom = this._config.preview?.(this.rootElement);
        const preview = custom ?? cloneForDrag(this.rootElement);
        preview.classList.add(DRAG_PREVIEW_CLASS);
        preview.classList.remove(DRAG_CLASS, DRAGGING_CLASS);
        const rect = this._rootRect;
        if (!custom && rect) {
            // A clone outside the layout loses the size the layout gave the root.
            preview.style.width = `${rect.width}px`;
            preview.style.height = `${rect.height}px`;
        }
        preview.style.position = 'fixed';
        preview.style.margin = '0';
        preview.style.pointerEvents = 'none';
        preview.style.zIndex = '1000';
        return preview;
    }

    /** Creates the placeholder. */
    private _buildPlaceholder(): HTMLElement {
        const custom = this._config.placeholder?.(this.rootElement);
        const placeholder = custom ?? cloneForDrag(this.rootElement);
        placeholder.classList.add(DRAG_PLACEHOLDER_CLASS);
        placeholder.classList.remove(DRAG_CLASS, DRAGGING_CLASS);
        return placeholder;
    }

    /** Places the preview so that the point pressed on the root stays under the pointer. */
    private _positionPreview(point: DragPoint): void {
        const preview = this._previewElement;
        const rect = this._rootRect;
        if (!preview || !rect) return;
        const offsetX = this._origin.x - rect.left;
        const offsetY = this._origin.y - rect.top;
        preview.style.left = `${point.x - offsetX}px`;
        preview.style.top = `${point.y - offsetY}px`;
    }

    /** Translates an element. */
    private _applyTransform(element: HTMLElement, vector: DragVector): void {
        element.style.transform = `translate3d(${vector.x}px, ${vector.y}px, 0)`;
    }

    /** Applies the axis and the boundary to the distance travelled. */
    private _constrain(delta: DragVector): DragVector {
        const axis = this._config.axis ?? 'free';
        const constrained = {
            x: axis === 'y' ? 0 : delta.x,
            y: axis === 'x' ? 0 : delta.y
        };

        const boundary = this._config.boundary;
        const rect = this._rootRect;
        if (!boundary || !rect) return constrained;

        const bounds = boundary.getBoundingClientRect();
        const minX = bounds.left - rect.left;
        const maxX = bounds.right - rect.right;
        const minY = bounds.top - rect.top;
        const maxY = bounds.bottom - rect.bottom;
        return {
            x: clampOrMidpoint(constrained.x, minX, maxX),
            y: clampOrMidpoint(constrained.y, minY, maxY)
        };
    }
}

/** Holds a value between two bounds, or gives their midpoint when they cross. */
function clampOrMidpoint(value: number, min: number, max: number): number {
    if (min > max) return (min + max) / 2;
    return Math.min(Math.max(value, min), max);
}
