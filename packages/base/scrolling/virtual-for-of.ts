import {
    DestroyRef,
    Directive,
    effect,
    EmbeddedViewRef,
    inject,
    input,
    numberAttribute,
    TemplateRef,
    untracked,
    ViewContainerRef
} from '@angular/core';
import { devWarning, Listeners } from '@durusu/base/utils';
import { VirtualScrollRepeater } from './virtual-scroll-repeater';
import { ListRange } from './virtual-scroll-strategy';
import { injectVirtualScrollViewport, VirtualScrollViewport } from './virtual-scroll-viewport';

/** The context of an item `VirtualFor` renders. */
export interface VirtualForContext<T> {
    /** The item. */
    $implicit: T;
    /** The array given to `*durusuVirtualFor`. */
    durusuVirtualForOf: readonly T[];
    /** The item's index in the whole array. */
    index: number;
    /** The number of items in the whole array. */
    count: number;
    /** Whether the item is the first in the array. */
    first: boolean;
    /** Whether the item is the last in the array. */
    last: boolean;
    /** Whether the item's index is even. */
    even: boolean;
    /** Whether the item's index is odd. */
    odd: boolean;
}

/** `Node.ELEMENT_NODE`, written out so that no global `Node` is needed. */
const ELEMENT_NODE = 1;

/** Creates the error thrown when a range that is not rendered is measured. */
export function getVirtualForUnrenderedRangeError(): Error {
    return Error(
        '[durusuVirtualFor] Cannot measure a range that is not rendered. Measure only items ' +
            'within the rendered range.'
    );
}

/** Creates the error thrown when the repeater is not inside a virtual scroll viewport. */
export function getVirtualForWithoutViewportError(): Error {
    return Error(
        '[durusuVirtualFor] The repeater is not inside a virtual scroll viewport. Put it inside ' +
            '`<durusu-virtual-scroll-viewport>`, or use `@for` for a list that is not virtual.'
    );
}

/** Gets the viewport around the repeater, and throws when there is none. */
function requireViewport(): VirtualScrollViewport {
    const viewport = injectVirtualScrollViewport();
    if (!viewport) throw getVirtualForWithoutViewportError();
    return viewport;
}

/** Creates the error thrown when a view the repeater rendered is missing, which is a bug. */
function getVirtualForMissingViewError(slot: number): Error {
    return Error(`[durusuVirtualFor] No rendered view at slot ${slot}. This is a bug in Durusu.`);
}

/** Gets the warning shown in development when the rendered items have duplicate track keys. */
function duplicateTrackKeysWarning(): string {
    return (
        '[durusuVirtualFor] Duplicate track keys in the rendered range. Views are matched to ' +
        'items by key, so duplicates reuse the wrong rows. Return a key unique to each item.'
    );
}

/** Measures the start or end of an element along an orientation. */
function getOffset(
    orientation: 'horizontal' | 'vertical',
    direction: 'start' | 'end',
    element: Element
): number {
    const rect = element.getBoundingClientRect();
    if (orientation === 'horizontal') {
        return direction === 'start' ? rect.left : rect.right;
    }
    return direction === 'start' ? rect.top : rect.bottom;
}

/** Gets the first or last element among a view's root nodes. */
function edgeElement(view: EmbeddedViewRef<unknown>, edge: 'first' | 'last'): Element | null {
    const nodes = view.rootNodes as Node[];
    if (edge === 'first') {
        for (const node of nodes) if (node.nodeType === ELEMENT_NODE) return node as Element;
        return null;
    }
    for (let index = nodes.length - 1; index > -1; index--) {
        const node = nodes[index];
        if (node?.nodeType === ELEMENT_NODE) return node as Element;
    }
    return null;
}

/** Directive that renders the items in a virtual scroll viewport's rendered range. */
@Directive({
    selector: '[durusuVirtualFor][durusuVirtualForOf]'
})
export class VirtualFor<T> implements VirtualScrollRepeater<T> {
    private _viewContainerRef = inject(ViewContainerRef);
    private _template = inject<TemplateRef<VirtualForContext<T>>>(TemplateRef);
    private _viewport = requireViewport();

    /**
     * Implemented as part of `VirtualScrollRepeater`.
     * @docs-private
     */
    readonly dataChanges = new Listeners<readonly T[]>();

    /** The items to render. */
    readonly durusuVirtualForOf = input<readonly T[] | null | undefined>([]);

    /** Gets an item's key, as `@for`'s `track` does. */
    readonly durusuVirtualForTrack = input<((index: number, item: T) => unknown) | undefined>(
        undefined
    );

    /** The number of views kept for reuse when fewer items are rendered. 0 keeps none. */
    readonly durusuVirtualForTemplateCacheSize = input(20, { transform: numberAttribute });

    private _renderedRange: ListRange = { start: 0, end: 0 };
    private _viewCache: EmbeddedViewRef<VirtualForContext<T>>[] = [];
    /** The track key of the view at each place in the container, in the container's order. */
    private _renderedKeys: unknown[] = [];
    private _data: readonly T[] = [];
    private _stopRange: (() => void) | undefined;

    constructor() {
        // The track function is read as well as the data, so that a new one renders again.
        effect(() => {
            const data = this.durusuVirtualForOf() ?? [];
            this.durusuVirtualForTrack();
            untracked(() => {
                this._data = data;
                this.dataChanges.emit(data);
                this._render();
            });
        });

        this._stopRange = this._viewport.renderedRangeChanges.listen(range => {
            this._renderedRange = range;
            this._render();
        });
        this._viewport.attach(this as VirtualScrollRepeater<unknown>);

        inject(DestroyRef).onDestroy(() => {
            // The listener goes first because detaching resets the viewport's data length, which
            // emits a range change straight back to `_render`.
            this._stopRange?.();
            this._viewport.detach();
            this.dataChanges.clear();
            for (const view of this._viewCache) view.destroy();
            this._viewCache = [];
            this._renderedKeys = [];
        });
    }

    /**
     * Implemented as part of `VirtualScrollRepeater`.
     * @docs-private
     */
    get data(): readonly T[] {
        return this._data;
    }

    /**
     * Implemented as part of `VirtualScrollRepeater`.
     * @docs-private
     */
    measureRangeSize(range: ListRange, orientation: 'horizontal' | 'vertical'): number {
        if (range.start >= range.end) return 0;
        if (range.start < this._renderedRange.start || range.end > this._renderedRange.end) {
            throw getVirtualForUnrenderedRangeError();
        }

        const renderedStartIndex = range.start - this._renderedRange.start;
        const rangeLength = range.end - range.start;

        // The first and last rendered elements bound the size.
        let first: Element | null = null;
        let last: Element | null = null;
        for (let index = 0; index < rangeLength && !first; index++) {
            const view = this._viewAt(index + renderedStartIndex);
            first = view ? edgeElement(view, 'first') : null;
        }
        for (let index = rangeLength - 1; index > -1 && !last; index--) {
            const view = this._viewAt(index + renderedStartIndex);
            last = view ? edgeElement(view, 'last') : null;
        }
        return first && last
            ? getOffset(orientation, 'end', last) - getOffset(orientation, 'start', first)
            : 0;
    }

    /** Gets the view at a place in the container. */
    private _viewAt(index: number): EmbeddedViewRef<VirtualForContext<T>> | null {
        return this._viewContainerRef.get(index) as EmbeddedViewRef<VirtualForContext<T>> | null;
    }

    /** Gets a view `_render` has just made sure of, and throws if it is missing. */
    private _requireViewAt(index: number): EmbeddedViewRef<VirtualForContext<T>> {
        const view = this._viewAt(index);
        if (!view) throw getVirtualForMissingViewError(index);
        return view;
    }

    /** Renders the items in the rendered range. */
    private _render(): void {
        const { start, end } = this._renderedRange;
        const data = this._data;
        const count = data.length;
        const window = data.slice(start, Math.max(start, Math.min(end, count)));
        const renderCount = window.length;
        const track = this.durusuVirtualForTrack();

        const keys = window.map((item, slot) => (track ? track(start + slot, item) : slot));
        const wanted = new Set(keys);

        if (typeof ngDevMode !== 'undefined' && ngDevMode && wanted.size !== renderCount) {
            devWarning(duplicateTrackKeysWarning());
        }

        for (const [slot, item] of window.entries()) {
            const key = keys[slot];

            if (this._renderedKeys[slot] !== key) {
                const found = this._renderedKeys.indexOf(key, slot + 1);
                if (found > -1) {
                    // The key is wanted, but further on, so its view is moved
                    // rather than created again.
                    this._viewContainerRef.move(this._requireViewAt(found), slot);
                    this._renderedKeys.splice(found, 1);
                    this._renderedKeys.splice(slot, 0, key);
                } else if (
                    slot < this._viewContainerRef.length &&
                    !wanted.has(this._renderedKeys[slot])
                ) {
                    // No view has this key, and the view here is not wanted elsewhere,
                    // so it is reused where it is.
                    this._renderedKeys[slot] = key;
                } else {
                    this._insertView(slot, item, key);
                }
            }

            const view = this._requireViewAt(slot);
            const context = view.context;
            context.$implicit = item;
            context.durusuVirtualForOf = data;
            context.index = start + slot;
            context.count = count;
            context.first = start + slot === 0;
            context.last = start + slot === count - 1;
            context.even = (start + slot) % 2 === 0;
            context.odd = !context.even;
            view.detectChanges();
        }

        // The views no longer needed are cached up to the limit, and the rest destroyed.
        while (this._viewContainerRef.length > renderCount) {
            const last = this._viewContainerRef.length - 1;
            const view = this._viewContainerRef.detach(last) as EmbeddedViewRef<
                VirtualForContext<T>
            >;
            this._renderedKeys.splice(last, 1);
            if (this._viewCache.length < this.durusuVirtualForTemplateCacheSize()) {
                this._viewCache.push(view);
            } else {
                view.destroy();
            }
        }
    }

    /** Puts a cached view, or a new one, at a place in the container. */
    private _insertView(slot: number, item: T, key: unknown): void {
        const cached = this._viewCache.pop();
        if (cached) {
            this._viewContainerRef.insert(cached, slot);
        } else {
            this._viewContainerRef.createEmbeddedView(
                this._template,
                {
                    $implicit: item,
                    durusuVirtualForOf: this._data,
                    index: -1,
                    count: -1,
                    first: false,
                    last: false,
                    even: false,
                    odd: false
                },
                slot
            );
        }
        this._renderedKeys.splice(slot, 0, key);
    }

    /** Narrows the template's context for Angular's template type checking. */
    static ngTemplateContextGuard<T>(
        _directive: VirtualFor<T>,
        _context: unknown
    ): _context is VirtualForContext<T> {
        return true;
    }
}
