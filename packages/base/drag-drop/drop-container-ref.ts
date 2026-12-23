import { clamp, Listeners } from '@durusu/base/utils';
import { getDirection } from '@durusu/base/bidi';
import { scrollableAncestor } from '@durusu/base/scrolling';
import { clientBoxOf } from './client-box';
import { DragEndReason, DragPoint } from './drag-gesture';
import { DragRef } from './drag-ref';

/** Possible axes a container lays its items out along. */
export type DropOrientation = 'vertical' | 'horizontal';

/** Possible places a drop lands, relative to the item it is over. */
export type DropZone = 'before' | 'into' | 'after';

/** Possible ways a container reads a drop. */
export type DropMode = 'between' | 'bands';

/** Where a drop would land. */
export interface DropTarget {
    /** The index of the item the drop is on, among the container's items. */
    index: number;
    /** Where the drop lands relative to that item. */
    zone: DropZone;
}

/** Event emitted when an item is dropped in a container. */
export interface DropEvent {
    /** The item that was dropped. */
    item: DragRef;
    /** The container the item was dropped in. */
    container: DropContainerRef;
    /** The container the item came from. */
    previousContainer: DropContainerRef;
    /** The item's index in the container it came from. */
    previousIndex: number;
    /** The index the item lands at, once it is removed from where it was. */
    currentIndex: number;
    /** Where the drop landed relative to the item it was on. */
    zone: DropZone;
    /** The item the drop landed in, for an `into` drop, or null. */
    target: DragRef | null;
    /** Whether the pointer was over this container when the item was dropped. */
    pointerOverContainer: boolean;
    /** Why the drag ended. */
    reason: DragEndReason;
}

/** Object that can be used to configure a `DropContainerRef`. */
export interface DropContainerConfig {
    /** The axis the items are laid out along. Defaults to `'vertical'`. */
    orientation?: DropOrientation | undefined;
    /** How a drop is read. Defaults to `'between'`. */
    mode?: DropMode | undefined;
    /** Share of a row's length for each of the `before` and `after` bands. */
    edgeRatio?: number | undefined;
    /** Whether an item may enter the container at all. */
    canEnter?: ((item: DragRef, container: DropContainerRef) => boolean) | undefined;
    /** Whether an item may land at an index. */
    canSort?: ((index: number, item: DragRef, container: DropContainerRef) => boolean) | undefined;
    /** Whether the items move aside to show where the drop will land. */
    sorting?: boolean | undefined;
    /** Gets the items, in order, when a drag starts. */
    provideItems?: (() => readonly DragRef[]) | undefined;
    /** Data to hand back in drop events. */
    data?: unknown;
}

/** Class of every container. */
export const DROP_CONTAINER_CLASS = 'dub-drop-container';
/** Class of a container while a drag is over it. */
export const DROP_CONTAINER_RECEIVING_CLASS = 'dub-drop-container--receiving';
/** Class of a container while one of its own items is being dragged. */
export const DROP_CONTAINER_DRAGGING_CLASS = 'dub-drop-container--dragging';

const DEFAULT_EDGE_RATIO = 0.25;

/** How far outside the container, as a share of its size, the pointer still sorts. */
const PROXIMITY_RATIO = 0.05;

/** An item's geometry, measured when a drag started. */
interface CachedItem {
    item: DragRef;
    rect: DOMRect;
    /** The offset applied to the item to show the gap. */
    shift: number;
    /** The item's own transform before the gap opened. */
    initialTransform: string;
}

/** A container that items are dragged within, and between. */
export class DropContainerRef {
    /** Emits when an item from another container enters this one. */
    readonly entered = new Listeners<{ item: DragRef; container: DropContainerRef }>();
    /** Emits when an item being dragged leaves this container for another. */
    readonly exited = new Listeners<{ item: DragRef; container: DropContainerRef }>();
    /** Emits when an item is dropped in this container. */
    readonly dropped = new Listeners<DropEvent>();
    /** Emits when the place a drop would land changes. */
    readonly sorted = new Listeners<{ item: DragRef; target: DropTarget }>();

    /** Containers that an item may be moved into from this one. */
    connectedTo: DropContainerRef[] = [];

    /** Data to hand back in drop events. */
    data: unknown;

    private _items: DragRef[] = [];
    private _cache: CachedItem[] = [];
    /** The item being dragged over this container. */
    private _active: DragRef | null = null;
    /** The container the active item came from. */
    private _activeFrom: DropContainerRef | null = null;
    private _target: DropTarget = { index: 0, zone: 'before' };
    private _previousIndex = -1;
    private _scrollAtMeasure = { top: 0, left: 0 };
    /** The element that scrolls under this container, the container itself, or an ancestor. */
    private _scrollSource: HTMLElement | null = null;

    constructor(
        /** The container element. */
        readonly element: HTMLElement,
        private _config: DropContainerConfig = {}
    ) {
        this.data = _config.data;
        element.classList.add(DROP_CONTAINER_CLASS);
    }

    /** The axis the items are laid out along. */
    get orientation(): DropOrientation {
        return this._config.orientation ?? 'vertical';
    }

    /** Whether the container lays out right to left, which turns a horizontal list round. */
    isRightToLeft(): boolean {
        return getDirection(this.element) === 'rtl';
    }

    /** How a drop is read. */
    get mode(): DropMode {
        return this._config.mode ?? 'between';
    }

    /** The items in this container, in document order. */
    get items(): readonly DragRef[] {
        return this._items;
    }

    /** Whether a drag is over this container. */
    get isReceiving(): boolean {
        return this._active !== null;
    }

    /** Sets the items, in document order, and makes this their container. */
    withItems(items: readonly DragRef[]): this {
        this._items = [...items];
        for (const item of this._items) item.container = this;
        return this;
    }

    /** Changes some of the options. */
    withConfig(config: DropContainerConfig): this {
        this._config = { ...this._config, ...config };
        return this;
    }

    /** Whether this container would take an item. */
    accepts(item: DragRef): boolean {
        return this._config.canEnter?.(item, this) ?? true;
    }

    /** Whether a point is inside this container's box. */
    contains(point: DragPoint): boolean {
        const rect = clientBoxOf(this.element);
        return (
            point.x >= rect.left &&
            point.x <= rect.right &&
            point.y >= rect.top &&
            point.y <= rect.bottom
        );
    }

    /** Whether a point is close enough to the container to sort its items. */
    isNear(point: DragPoint): boolean {
        const rect = clientBoxOf(this.element);
        const slackX = rect.width * PROXIMITY_RATIO;
        const slackY = rect.height * PROXIMITY_RATIO;
        return (
            point.x >= rect.left - slackX &&
            point.x <= rect.right + slackX &&
            point.y >= rect.top - slackY &&
            point.y <= rect.bottom + slackY
        );
    }

    /** Moves the measured geometry by how far the container has scrolled since it was measured. */
    handleScroll(): void {
        if (!this._cache.length) return;
        const now = this._scrollPosition();
        const top = this._scrollAtMeasure.top - now.top;
        const left = this._scrollAtMeasure.left - now.left;
        if (top === 0 && left === 0) return;
        this._scrollAtMeasure = now;
        for (const entry of this._cache) {
            entry.rect = shiftRect(entry.rect, top, left);
        }
    }

    /**
     * Forgets an item that was destroyed, during a drag or not.
     * @docs-private
     */
    forget(item: DragRef): void {
        const index = this._cache.findIndex(entry => entry.item === item);
        if (index > -1) this._cache.splice(index, 1);
        this._items = this._items.filter(existing => existing !== item);
        if (this._active === item) {
            this._clearShifts();
            this._active = null;
            this.element.classList.remove(
                DROP_CONTAINER_DRAGGING_CLASS,
                DROP_CONTAINER_RECEIVING_CLASS
            );
        }
    }

    /**
     * Starts a drag of one of this container's items.
     * @docs-private
     */
    start(item: DragRef): void {
        this._refreshItems();
        this._active = item;
        this._activeFrom = this;
        this._previousIndex = this._items.indexOf(item);
        this.element.classList.add(DROP_CONTAINER_DRAGGING_CLASS, DROP_CONTAINER_RECEIVING_CLASS);
        this._measure();
        this._target = { index: Math.max(this._previousIndex, 0), zone: 'before' };
    }

    /**
     * Updates where a drop would land, for a pointer move over this container.
     * @docs-private
     */
    move(item: DragRef, point: DragPoint): void {
        if (this._active !== item) return;
        if (!this.isNear(point)) return;
        const target = this.targetAt(point);
        if (target.index === this._target.index && target.zone === this._target.zone) return;
        if (!this._allows(target, item)) return;
        this._target = target;
        this._applyShifts();
        this.sorted.emit({ item, target });
    }

    /** Takes an item that is being dragged from another container. */
    enter(item: DragRef, point: DragPoint): void {
        if (this._active === item) return;
        this._refreshItems();
        const from = item.container;
        from?.exit(item);
        this._active = item;
        this._activeFrom = from ?? this;
        this._previousIndex = from === this ? this._items.indexOf(item) : -1;
        item.container = this;
        this.element.classList.add(DROP_CONTAINER_RECEIVING_CLASS);
        this._measure();
        this._target = this.targetAt(point);
        this._applyShifts();
        this.entered.emit({ item, container: this });
    }

    /** Gives up an item that has moved on to another container. */
    exit(item: DragRef): void {
        if (this._active !== item) return;
        this._active = null;
        this._clearShifts();
        this.element.classList.remove(DROP_CONTAINER_RECEIVING_CLASS);
        this.exited.emit({ item, container: this });
    }

    /**
     * Ends a drag over this container, and emits the drop unless it was cancelled.
     * @docs-private
     */
    finish(item: DragRef, point: DragPoint, reason: DragEndReason): void {
        if (this._active !== item) return;
        const over = this.contains(point);
        const pointerTarget = this.isNear(point) ? this.targetAt(point) : this._target;
        // A drop where `canSort` refuses the item lands at the last place it allowed.
        const target =
            reason === 'cancel'
                ? this._restingTarget(item)
                : this._allows(pointerTarget, item)
                  ? pointerTarget
                  : this._target;
        const previousContainer = this._activeFrom ?? this;
        const previousIndex =
            previousContainer === this
                ? this._previousIndex
                : previousContainer.items.indexOf(item);

        // The item landed in is read from the measured geometry, so it is read before that goes.
        const landedOn = target.zone === 'into' ? (this._cache[target.index]?.item ?? null) : null;
        this._clearShifts();
        this.element.classList.remove(
            DROP_CONTAINER_DRAGGING_CLASS,
            DROP_CONTAINER_RECEIVING_CLASS
        );
        this._active = null;
        this._activeFrom = null;

        if (reason === 'cancel') {
            item.container = previousContainer;
            return;
        }

        this.dropped.emit({
            item,
            container: this,
            previousContainer,
            previousIndex,
            currentIndex: this._landingIndex(
                target,
                previousContainer === this ? this._previousIndex : -1
            ),
            zone: target.zone,
            target: landedOn,
            pointerOverContainer: over,
            reason
        });
    }

    /** Gets where a drop at a point would land. */
    targetAt(point: DragPoint): DropTarget {
        const cache = this._cache;
        if (!cache.length) return { index: 0, zone: 'before' };

        const vertical = this.orientation === 'vertical';
        // A row in a right to left layout starts at its right, so it is read along a mirrored axis.
        const mirrored = !vertical && this.isRightToLeft();
        const position = vertical ? point.y : mirrored ? -point.x : point.x;
        const startOf = (rect: DOMRect) =>
            vertical ? rect.top : mirrored ? -rect.right : rect.left;
        const endOf = (rect: DOMRect) =>
            vertical ? rect.bottom : mirrored ? -rect.left : rect.right;
        const first = cache[0];
        if (!first) return { index: 0, zone: 'before' };
        const hovered = cache.findIndex(
            entry => position >= startOf(entry.rect) && position <= endOf(entry.rect)
        );

        if (hovered === -1) {
            // Past either end, the drop lands before the first item or after the last.
            const beforeStart = position < startOf(first.rect);
            return beforeStart
                ? { index: 0, zone: 'before' }
                : { index: cache.length - 1, zone: 'after' };
        }

        const entry = cache[hovered];
        if (!entry) return { index: 0, zone: 'before' };
        const rect = entry.rect;
        const start = startOf(rect);
        const length = vertical ? rect.height : rect.width;
        const ratio = length > 0 ? (position - start) / length : 0;
        const edge = this._config.edgeRatio ?? DEFAULT_EDGE_RATIO;

        if (this.mode === 'bands') {
            if (ratio < edge) return { index: hovered, zone: 'before' };
            if (ratio > 1 - edge) return { index: hovered, zone: 'after' };
            return { index: hovered, zone: 'into' };
        }
        return { index: hovered, zone: ratio < 0.5 ? 'before' : 'after' };
    }

    /**
     * Drops an item on a target chosen without a pointer, and emits the drop unless it was
     * cancelled.
     */
    dropAt(
        item: DragRef,
        target: DropTarget,
        previousIndex: number,
        reason: DragEndReason = 'drop'
    ): void {
        const previousContainer = item.container ?? this;
        if (reason === 'cancel') return;
        this.dropped.emit({
            item,
            container: this,
            previousContainer,
            previousIndex,
            currentIndex: this._landingIndex(
                target,
                previousContainer === this ? previousIndex : -1
            ),
            zone: target.zone,
            target: target.zone === 'into' ? (this._items[target.index] ?? null) : null,
            pointerOverContainer: false,
            reason
        });
    }

    /**
     * Gets the index an item would have after a drop on a target, which is the drop's
     * `currentIndex`.
     */
    landingIndexOf(target: DropTarget, previousIndex: number): number {
        return this._landingIndex(target, previousIndex);
    }

    /** Whether `canSort` lets an item land on a target. */
    allowsRest(item: DragRef, target: DropTarget, previousIndex: number): boolean {
        const canSort = this._config.canSort;
        if (!canSort) return true;
        return canSort(this._landingIndex(target, previousIndex), item, this);
    }

    /** Gets the index an item would have after a drop on a target. */
    private _landingIndex(target: DropTarget, previousIndex: number): number {
        if (target.zone === 'into') return target.index;
        const raw = target.zone === 'after' ? target.index + 1 : target.index;
        // Removing the item from where it was moves everything after it back by one.
        const movedWithin = previousIndex > -1;
        const adjusted = movedWithin && previousIndex < raw ? raw - 1 : raw;
        const limit = movedWithin ? this._items.length - 1 : this._items.length;
        return clamp(adjusted, 0, limit);
    }

    /** Whether an item may land on a target. */
    private _allows(target: DropTarget, item: DragRef): boolean {
        // Nothing may be dropped into itself, since in a tree that would make a node its own
        // parent.
        if (target.zone === 'into' && this._cache[target.index]?.item === item) return false;
        return this.allowsRest(item, target, this._previousIndex);
    }

    /** Gets where a cancelled drag leaves an item, where it started. */
    private _restingTarget(item: DragRef): DropTarget {
        const index = Math.max(this._items.indexOf(item), 0);
        return { index, zone: 'before' };
    }

    /** Measures the items, and the scroll position the measurements are relative to. */
    private _measure(): void {
        // What scrolls may be a panel around the container.
        this._scrollSource =
            scrollableAncestor(this.element, { includeSelf: true, overflowing: true }) ??
            this.element;
        this._scrollAtMeasure = this._scrollPosition();
        this._cache = this._items.map(item => ({
            item,
            rect: item.rootElement.getBoundingClientRect(),
            shift: 0,
            initialTransform: item.rootElement.style.transform || ''
        }));
    }

    /** Gets the scroll position of the scroller and the window together. */
    private _scrollPosition(): { top: number; left: number } {
        const view = this.element.ownerDocument.defaultView;
        const source = this._scrollSource;
        return {
            top: (source?.scrollTop ?? 0) + (view?.scrollY ?? 0),
            left: (source?.scrollLeft ?? 0) + (view?.scrollX ?? 0)
        };
    }

    /** Opens a gap where the drop would land, by moving the items around it aside. */
    private _applyShifts(): void {
        if (this._config.sorting === false || this.mode === 'bands') return;
        const active = this._active;
        if (!active) return;

        const vertical = this.orientation === 'vertical';
        // Forward along a right to left row is toward the left.
        const sign = !vertical && this.isRightToLeft() ? -1 : 1;
        const activeIndex = this._cache.findIndex(entry => entry.item === active);
        const size = this._activeSize();
        const landing = this._target.zone === 'after' ? this._target.index + 1 : this._target.index;

        for (let index = 0; index < this._cache.length; index++) {
            const entry = this._cache[index];
            if (!entry || entry.item === active) continue;
            let shift = 0;
            if (activeIndex === -1) {
                // For an item from another container, everything from the gap on moves forward.
                if (index >= landing) shift = size;
            } else if (index > activeIndex && index < landing) {
                shift = -size;
            } else if (index < activeIndex && index >= landing) {
                shift = size;
            }
            if (shift !== entry.shift) {
                entry.shift = shift;
                // The item's own transform is kept, since it may be rotated or scaled.
                const gap = `translate3d(${vertical ? 0 : sign * shift}px, ${vertical ? shift : 0}px, 0)`;
                entry.item.rootElement.style.transform = shift
                    ? combineTransforms(gap, entry.initialTransform)
                    : entry.initialTransform;
            }
        }
    }

    /** Gets the size of the dragged item along the container's axis. */
    private _activeSize(): number {
        const active = this._active;
        const cached = this._cache.find(entry => entry.item === active);
        const rect = cached?.rect ?? active?.rootElement.getBoundingClientRect();
        if (!rect) return 0;
        return this.orientation === 'vertical' ? rect.height : rect.width;
    }

    /** Puts every item's own transform back, and forgets the measurements. */
    private _clearShifts(): void {
        for (const entry of this._cache) {
            if (entry.shift) entry.item.rootElement.style.transform = entry.initialTransform;
            entry.shift = 0;
        }
        this._cache = [];
    }

    /** Gets the items again from `provideItems`, when the config has it. */
    private _refreshItems(): void {
        const provided = this._config.provideItems?.();
        if (provided) this.withItems(provided);
    }

    /** Puts the items back, removes the container's classes, and stops every listener. */
    destroy(): void {
        this._clearShifts();
        this.element.classList.remove(
            DROP_CONTAINER_CLASS,
            DROP_CONTAINER_RECEIVING_CLASS,
            DROP_CONTAINER_DRAGGING_CLASS
        );
        this.entered.clear();
        this.exited.clear();
        this.dropped.clear();
        this.sorted.clear();
    }
}

/** Copies a rect, moved by a scroll distance. */
function shiftRect(rect: DOMRect, top: number, left: number): DOMRect {
    return {
        ...rect.toJSON?.(),
        top: rect.top + top,
        bottom: rect.bottom + top,
        left: rect.left + left,
        right: rect.right + left,
        width: rect.width,
        height: rect.height,
        x: rect.x + left,
        y: rect.y + top,
        toJSON: () => rect
    } as DOMRect;
}

/** Puts an offset in front of an element's existing transform. */
function combineTransforms(ours: string, existing: string): string {
    return existing && existing !== 'none' ? `${ours} ${existing}` : ours;
}

/** Moves an item within an array, in place, and returns the array. */
export function moveItemInArray<T>(array: T[], from: number, to: number): T[] {
    const size = array.length;
    if (size === 0) return array;
    const source = clampIndex(from, size - 1);
    const destination = clampIndex(to, size - 1);
    if (source === destination) return array;
    const [moved] = array.splice(source, 1);
    array.splice(destination, 0, moved as T);
    return array;
}

/** Moves an item from one array into another, in place. */
export function transferArrayItem<T>(from: T[], to: T[], fromIndex: number, toIndex: number): void {
    if (!from.length) return;
    const source = clampIndex(fromIndex, from.length - 1);
    const [moved] = from.splice(source, 1);
    to.splice(clampIndex(toIndex, to.length), 0, moved as T);
}

/** Clamps an index to a range starting at 0, treating a value that is not finite as 0. */
function clampIndex(index: number, max: number): number {
    if (!Number.isFinite(index)) return 0;
    return clamp(Math.floor(index), 0, max);
}
