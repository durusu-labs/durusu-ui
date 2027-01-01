import { ApplicationRef, DOCUMENT, inject, Service } from '@angular/core';
import { getDirection } from '@durusu/base/bidi';
import { SharedResizeObserver } from '@durusu/base/observers';
import { requestFrame } from '@durusu/base/utils';

/** Report of an observation for an element. */
type EntryListener = (entry: IntersectionObserverEntry) => void;

/** One shared observer, and the listener of each element it watches. */
interface ObserverPool {
    readonly observer: IntersectionObserver;
    readonly listeners: Map<Element, EntryListener>;
}

/** Frame listeners of one scroller, and how to stop listening to it. */
interface ScrollPool {
    readonly listeners: Set<() => void>;
    readonly stop: () => void;
}

/**
 * Axis a scroller scrolls along: `block` down, or `inline` across.
 * @docs-private
 */
export type _ScrollAxis = 'block' | 'inline';

/**
 * Box of the scroller, in viewport coordinates.
 * @docs-private
 */
export interface _VisibleBox {
    readonly top: number;
    readonly bottom: number;
    readonly left: number;
    readonly right: number;
    readonly width: number;
    readonly height: number;
}

/** Distance in pixels an observer's root reaches back, so a jump past an element still reports. */
const BEHIND = 1_000_000;

/** Reads queued in the running batch, each returning its write. */
let batched: Array<() => () => void> | null = null;

/**
 * Runs `run`, then every queued read before every write, so styles resolve once.
 * @docs-private
 */
export function _batchStyles(run: () => void): void {
    if (batched) {
        run();
        return;
    }
    const reads: Array<() => () => void> = [];
    batched = reads;
    try {
        run();
    } finally {
        batched = null;
    }
    const writes = reads.map(read => read());
    for (const write of writes) write();
}

/**
 * Runs a read and then its write, now or with the running batch.
 * @docs-private
 */
export function _readThenWrite(read: () => () => void): void {
    if (batched) batched.push(read);
    else read()();
}

/**
 * Service that watches elements and scrollers with as few observers and listeners as possible.
 * @docs-private
 */
@Service()
export class _ScrollWatcher {
    private readonly _document = inject(DOCUMENT);
    private readonly _resizeObserver = inject(SharedResizeObserver);
    private readonly _observers = new Map<HTMLElement | null, Map<string, ObserverPool>>();
    private readonly _scrollers = new Map<HTMLElement | null, ScrollPool>();
    private _frame = 0;
    private _pending = new Set<() => void>();

    /** Listeners of the running frame that have yet to run. */
    private _due = new Set<() => void>();

    /** Whether this browser can watch intersections. */
    readonly supported =
        typeof IntersectionObserver !== 'undefined' &&
        typeof this._document.defaultView?.requestAnimationFrame === 'function';

    /** Whether a server render is being hydrated, so what's in view stays instead of arriving. */
    hydrating = false;

    constructor() {
        if (!this.supported || !this._document.querySelector('[ng-server-context]')) return;
        this.hydrating = true;
        inject(ApplicationRef)
            .whenStable()
            .then(() => (this.hydrating = false));
    }

    /** Watches an element against a root shrunk by `rootMargin`. Returns its stopper. */
    observe(
        element: Element,
        root: HTMLElement | null,
        rootMargin: string,
        listener: EntryListener
    ): () => void {
        let byMargin = this._observers.get(root);
        if (!byMargin) {
            byMargin = new Map();
            this._observers.set(root, byMargin);
        }
        let pool = byMargin.get(rootMargin);
        if (!pool) {
            const listeners = new Map<Element, EntryListener>();
            const observer = new IntersectionObserver(
                entries => {
                    // Only the latest entry per element counts; a fast scroll can report one twice.
                    const latest = new Map<Element, IntersectionObserverEntry>();
                    for (const entry of entries) latest.set(entry.target, entry);
                    _batchStyles(() => {
                        for (const entry of latest.values()) listeners.get(entry.target)?.(entry);
                    });
                },
                { root, rootMargin, threshold: 0 }
            );
            pool = { observer, listeners };
            byMargin.set(rootMargin, pool);
        }
        const current = pool;
        current.listeners.set(element, listener);
        current.observer.observe(element);

        return () => {
            if (current.listeners.get(element) !== listener) return;
            current.listeners.delete(element);
            current.observer.unobserve(element);
            if (current.listeners.size === 0) {
                current.observer.disconnect();
                byMargin.delete(rootMargin);
                if (byMargin.size === 0) this._observers.delete(root);
            }
        };
    }

    /** Runs a listener once per frame of scroll, resize or content change. Returns its stopper. */
    onScroll(scroller: HTMLElement | null, listener: () => void): () => void {
        let pool = this._scrollers.get(scroller);
        if (!pool) {
            pool = this._listen(scroller);
            this._scrollers.set(scroller, pool);
        }
        const current = pool;
        current.listeners.add(listener);
        this._schedule([listener]);

        return () => {
            current.listeners.delete(listener);
            // An earlier listener of the same frame may be what stopped this one.
            this._pending.delete(listener);
            this._due.delete(listener);
            if (current.listeners.size === 0) {
                current.stop();
                this._scrollers.delete(scroller);
            }
        };
    }

    /** Runs a listener in the next frame. */
    nextFrame(listener: () => void): void {
        this._schedule([listener]);
    }

    /** Listens to a scroller, the window's size and the content's size, for one pool. */
    private _listen(scroller: HTMLElement | null): ScrollPool {
        const listeners = new Set<() => void>();
        const view = this._document.defaultView;
        const target: EventTarget | null = scroller ?? view;
        const handler = () => this._schedule(listeners);
        const options: AddEventListenerOptions = { passive: true };
        target?.addEventListener('scroll', handler, options);
        view?.addEventListener('resize', handler, options);
        // Growing or shrinking content moves everything without a scroll.
        const content = scroller ?? this._document.body;
        const stops = [content ? this._resizeObserver.observe(content, handler) : () => {}];
        const first = scroller?.firstElementChild;
        if (first) stops.push(this._resizeObserver.observe(first, handler));
        return {
            listeners,
            stop: () => {
                target?.removeEventListener('scroll', handler, options);
                view?.removeEventListener('resize', handler, options);
                for (const stop of stops) stop();
            }
        };
    }

    /** Runs listeners in the next frame, each once. */
    private _schedule(listeners: Iterable<() => void>): void {
        for (const listener of listeners) this._pending.add(listener);
        if (this._frame) return;
        this._frame = requestFrame(this._document.defaultView, () => {
            this._frame = 0;
            this._due = this._pending;
            this._pending = new Set();
            for (const listener of this._due) {
                this._due.delete(listener);
                listener();
            }
        });
    }
}

/**
 * Returns a container's scroller: its `viewport`, itself, or `null` for the page.
 * @docs-private
 */
export function _scrollerOf(
    container: HTMLElement | { readonly viewport: HTMLElement } | null
): HTMLElement | null {
    if (container == null) return null;
    return 'viewport' in container ? container.viewport : container;
}

/** Overflow values that let an element scroll. */
const SCROLLS = /^(auto|scroll|overlay)$/;

/**
 * Returns the axis a scroller scrolls along. The page scrolls down.
 * @docs-private
 */
export function _axisOf(scroller: HTMLElement | null): _ScrollAxis {
    const view = scroller?.ownerDocument.defaultView;
    if (!scroller || typeof view?.getComputedStyle !== 'function') return 'block';
    const style = view.getComputedStyle(scroller);
    const vertical = style.writingMode.startsWith('vertical');
    const scrollsX = SCROLLS.test(style.overflowX);
    const scrollsY = SCROLLS.test(style.overflowY);
    // In vertical writing the block axis runs across the screen.
    const across = scrollsX && !scrollsY;
    const down = scrollsY && !scrollsX;
    if (vertical) return down ? 'inline' : 'block';
    return across ? 'inline' : 'block';
}

/**
 * Returns the root margin that puts the far edge at `offset` and reaches back past the start.
 * @docs-private
 */
export function _revealMargin(offset: string, axis: _ScrollAxis, rtl: boolean): string {
    const line = Number.parseFloat(offset) === 0 ? '0px' : `-${offset}`;
    const behind = `${BEHIND}px`;
    if (axis === 'block') return `${behind} 0px ${line} 0px`;
    // Across, the far edge is the inline end.
    return rtl ? `0px ${behind} 0px ${line}` : `0px ${line} 0px ${behind}`;
}

/**
 * Whether an element lies wholly behind the scroller's start edge.
 * @docs-private
 */
export function _isPast(
    box: DOMRectReadOnly,
    visible: _VisibleBox,
    axis: _ScrollAxis,
    rtl: boolean
): boolean {
    if (axis === 'block') return box.bottom <= visible.top;
    return rtl ? box.left >= visible.right : box.right <= visible.left;
}

/**
 * Whether any of an element's box shows in its scroller.
 * @docs-private
 */
export function _isShowing(box: DOMRectReadOnly, visible: _VisibleBox): boolean {
    return (
        box.bottom > visible.top &&
        box.top < visible.bottom &&
        box.right > visible.left &&
        box.left < visible.right
    );
}

/**
 * Whether an element is right to left.
 * @docs-private
 */
export function _isRtl(element: Element): boolean {
    return getDirection(element) === 'rtl';
}

/**
 * Returns the visible box of a scroller, or the viewport for the page.
 * @docs-private
 */
export function _visibleBox(scroller: HTMLElement | null, document: Document): _VisibleBox {
    if (scroller) {
        const box = scroller.getBoundingClientRect();
        const top = box.top + scroller.clientTop;
        const left = box.left + scroller.clientLeft;
        const width = scroller.clientWidth;
        const height = scroller.clientHeight;
        return { top, bottom: top + height, left, right: left + width, width, height };
    }
    const view = document.defaultView;
    const height = view?.innerHeight ?? document.documentElement.clientHeight;
    const width = view?.innerWidth ?? document.documentElement.clientWidth;
    return { top: 0, bottom: height, left: 0, right: width, width, height };
}

/**
 * Returns an element's progress along an axis through its scroller, as a `view()` timeline's
 * `cover` range. `shift` is how far its drawn box is moved from its layout place.
 * @docs-private
 */
export function _coverProgress(
    box: DOMRectReadOnly,
    visible: _VisibleBox,
    axis: _ScrollAxis,
    rtl: boolean,
    shift = 0
): number {
    if (axis === 'block') {
        const travel = visible.height + box.height;
        return travel > 0 ? (visible.bottom - (box.top - shift)) / travel : 1;
    }
    const travel = visible.width + box.width;
    if (travel <= 0) return 1;
    return rtl
        ? (box.right - shift - visible.left) / travel
        : (visible.right - (box.left - shift)) / travel;
}

/**
 * Returns an element's layout box, before its own `translate` and `scale`.
 * @docs-private
 */
export function _layoutBox(element: HTMLElement): DOMRectReadOnly {
    const box = element.getBoundingClientRect();
    const view = element.ownerDocument.defaultView;
    if (typeof view?.getComputedStyle !== 'function') return box;
    const style = view.getComputedStyle(element);
    const [x = 0, y = 0] = (style.translate === 'none' ? '' : style.translate)
        .split(' ')
        .map(part => Number.parseFloat(part) || 0);
    const [sx = 1, sy = sx] = (style.scale === 'none' ? '' : style.scale)
        .split(' ')
        .map(part => Number.parseFloat(part))
        .filter(part => Number.isFinite(part) && part !== 0);
    // Scaled about its centre, which the translation alone moves.
    const width = box.width / sx;
    const height = box.height / sy;
    const left = box.left + box.width / 2 - x - width / 2;
    const top = box.top + box.height / 2 - y - height / 2;
    return {
        x: left,
        y: top,
        left,
        top,
        width,
        height,
        right: left + width,
        bottom: top + height,
        toJSON: () => undefined
    };
}

/** Overflow values that don't scroll: visible or clipped. */
const PASSES = /^(visible|clip)$/;

/**
 * Whether a `view()` timeline would follow the intended scroller.
 * @docs-private
 */
export function _timelineFollows(element: Element, scroller: HTMLElement | null): boolean {
    const document = element.ownerDocument;
    const view = document.defaultView;
    if (typeof view?.getComputedStyle !== 'function') return false;
    let node = element.parentElement;
    while (node && node !== document.body && node !== document.documentElement) {
        if (node === scroller) return true;
        const style = view.getComputedStyle(node);
        if (!PASSES.test(style.overflowX) || !PASSES.test(style.overflowY)) return false;
        node = node.parentElement;
    }
    return scroller === null;
}

/**
 * Whether the browser runs CSS scroll-driven animations.
 * @docs-private
 */
export function _supportsViewTimeline(document: Document): boolean {
    const css = (document.defaultView as (Window & { CSS?: typeof CSS }) | null)?.CSS;
    return typeof css?.supports === 'function' && css.supports('animation-timeline: view()');
}
