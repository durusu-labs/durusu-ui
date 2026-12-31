import { cancelFrame, requestFrame } from '@durusu/base/utils';
import { originElement } from '../position/origin';
import { AnchoredOrigin, OverlayPoint } from '../position/placement';
import { listenForOutsideScroll } from './outside-scroll';

/** The panel a scroll policy acts on. */
export interface ScrollPolicyHost {
    /** The panel element. */
    readonly element: HTMLElement;
    /** Whether the panel has content attached. */
    hasAttached(): boolean;
    /** Detaches the panel's content. */
    detach(): void;
}

/** What a panel does about the page scrolling while it is open. */
export interface ScrollPolicy {
    /** Starts acting on the page's scrolling, for a panel that has just opened. */
    enable(host: ScrollPolicyHost): void;
    /** Stops acting on the page's scrolling. */
    disable(): void;
}

/** Class on the root element while the page's scroll is locked. */
export const SCROLL_BLOCKED_CLASS = 'dub-scroll-blocked';

/**
 * Width of the scrollbar the lock took away, on the root while the page is padded in its place.
 * Fixed elements ignore that padding, and inset themselves by this to stay where they are.
 */
export const SCROLLBAR_WIDTH_PROPERTY = '--dub-scrollbar-width';

/** The lock on one page's scroll, shared by every policy that holds it. */
interface PageLock {
    /** Number of policies that hold the lock. */
    holders: number;
    /**
     * The root's own right padding, to put back, while the lock pads the root in the
     * scrollbar's place; `null` while it pads nothing.
     */
    padding: string | null;
}

/** The lock on each document's scroll, which stacked modal panels share. */
const pageLocks = new WeakMap<Document, PageLock>();

/** Policy that locks the page's scroll while the panel is open. */
export class PageScrollLock implements ScrollPolicy {
    /** The lock this policy holds a share of, or `null` while it holds none. */
    private _lock: PageLock | null = null;

    constructor(private readonly _document: Document) {}

    /** Locks the page's scroll, or takes a share of the lock already on it. */
    enable(): void {
        if (this._lock) return;
        const root = this._document.documentElement;
        let held = pageLocks.get(this._document);
        // The page decides, so a lock whose class is gone was undone from outside, and is no lock
        // to share.
        if (held && !root.classList.contains(SCROLL_BLOCKED_CLASS)) {
            pageLocks.delete(this._document);
            held = undefined;
        }
        if (held) {
            held.holders++;
            this._lock = held;
            return;
        }
        const view = this._document.defaultView;
        if (!view) return;
        const lock: PageLock = { holders: 1, padding: null };
        // The scrollbar goes, so that a backdrop covers the whole window, and padding takes its
        // place, so that the page doesn't shift under it.
        // Browsers keep the window's scrollbar on the right in right-to-left pages too.
        // Measured only where there is layout: unlaid, the root has no width at all.
        const scrollbar = root.clientWidth > 0 ? view.innerWidth - root.clientWidth : 0;
        const style = scrollbar > 0 ? view.getComputedStyle(root) : null;
        // A page that keeps its gutter (`scrollbar-gutter: stable`) keeps it under the lock too:
        // padding as well would shift it by a scrollbar's width.
        if (style && !style.getPropertyValue('scrollbar-gutter').startsWith('stable')) {
            const padding = parseFloat(style.paddingRight) || 0;
            lock.padding = root.style.paddingRight;
            root.style.paddingRight = `${padding + scrollbar}px`;
            root.style.setProperty(SCROLLBAR_WIDTH_PROPERTY, `${scrollbar}px`);
        }
        root.classList.add(SCROLL_BLOCKED_CLASS);
        pageLocks.set(this._document, lock);
        this._lock = lock;
    }

    /** Gives up this policy's share of the lock, and unlocks the page with the last share. */
    disable(): void {
        const lock = this._lock;
        if (!lock) return;
        this._lock = null;
        // A lock that has since been replaced is not this policy's to release.
        if (pageLocks.get(this._document) !== lock || --lock.holders > 0) return;
        pageLocks.delete(this._document);
        const root = this._document.documentElement;
        root.classList.remove(SCROLL_BLOCKED_CLASS);
        if (!root.classList.length) root.removeAttribute('class');
        if (lock.padding !== null) {
            root.style.paddingRight = lock.padding;
            root.style.removeProperty(SCROLLBAR_WIDTH_PROPERTY);
            if (!root.getAttribute('style')) root.removeAttribute('style');
        }
    }
}

/** Policy that closes the panel on the first scroll outside it. */
export class CloseOnScroll implements ScrollPolicy {
    private _cleanup: (() => void) | undefined;

    constructor(private readonly _document: Document) {}

    /** Starts listening for scrolls outside the panel. */
    enable(host: ScrollPolicyHost): void {
        if (this._cleanup) return;
        this._cleanup = listenForOutsideScroll(this._document, host.element, () => {
            this.disable();
            if (host.hasAttached()) host.detach();
        });
    }

    /** Stops listening for scrolls. */
    disable(): void {
        this._cleanup?.();
        this._cleanup = undefined;
    }
}

/** Policy that closes the panel once its anchor leaves the view. */
export class CloseWhenAnchorHidden implements ScrollPolicy {
    private _cleanup: (() => void) | undefined;
    private readonly _visibility: AnchorVisibility;

    constructor(
        private readonly _document: Document,
        private readonly _anchor: () => AnchoredOrigin
    ) {
        this._visibility = new AnchorVisibility(_anchor(), _document);
    }

    /** Starts checking the anchor as the page scrolls. */
    enable(host: ScrollPolicyHost): void {
        if (this._cleanup) return;
        const view = this._document.defaultView;
        if (!view) return;
        let frame = 0;
        const stopScroll = listenForOutsideScroll(this._document, host.element, () => {
            if (frame) return;
            frame = requestFrame(view, () => {
                frame = 0;
                if (!host.hasAttached()) return;
                // Read at each check, since the anchor may have been replaced.
                this._visibility.setAnchor(this._anchor());
                if (this._visibility.isOutOfView()) host.detach();
            });
        });
        this._cleanup = () => {
            stopScroll();
            cancelFrame(view, frame);
        };
    }

    /** Stops checking the anchor. */
    disable(): void {
        this._cleanup?.();
        this._cleanup = undefined;
    }
}

/**
 * Gets the element an element is laid out in,
 * through the slot it is shown in or out of its shadow root.
 */
function flatParent(element: Element): Element | null {
    return (
        element.assignedSlot ??
        element.parentElement ??
        ((element.parentNode as ShadowRoot | null)?.host || null)
    );
}

/** Whether a computed overflow value clips. */
function clips(overflow: string): boolean {
    return (
        overflow === 'hidden' || overflow === 'scroll' || overflow === 'auto' || overflow === 'clip'
    );
}

/** A test of whether an anchor is still in view, which can be run again and again. */
export class AnchorVisibility {
    /** The ancestors that clip the anchor, or `null` until they are found. */
    private _clipping: Element[] | null = null;
    constructor(
        private _anchor: AnchoredOrigin,
        private readonly _document: Document
    ) {}

    /** Points the test at an anchor. */
    setAnchor(anchor: AnchoredOrigin): void {
        if (anchor === this._anchor) return;
        this._anchor = anchor;
        this._clipping = null;
    }

    /**
     * Whether the anchor has left the view, outside the viewport or scrolled away inside an
     * ancestor that clips it.
     */
    isOutOfView(): boolean {
        const view = this._document.defaultView;
        if (!view) return false;
        const root = this._document.documentElement;
        const width = root.clientWidth;
        const height = root.clientHeight;
        const anchor = originElement(this._anchor);
        if (!anchor) {
            const point = this._anchor as OverlayPoint;
            return point.x < 0 || point.y < 0 || point.x > width || point.y > height;
        }
        // An anchor no longer in the page reports an empty box, which would pass as in view.
        if (!anchor.isConnected) return true;
        const rect = anchor.getBoundingClientRect();
        if (rect.bottom < 0 || rect.top > height || rect.right < 0 || rect.left > width) {
            return true;
        }
        for (const ancestor of this._resolve(anchor, view)) {
            const bounds = ancestor.getBoundingClientRect();
            if (
                rect.bottom < bounds.top ||
                rect.top > bounds.bottom ||
                rect.right < bounds.left ||
                rect.left > bounds.right
            ) {
                return true;
            }
        }
        return false;
    }

    /** Gets the ancestors that clip the anchor, finding them on the first call. */
    private _resolve(anchor: Element, view: Window): Element[] {
        if (this._clipping) return this._clipping;
        const ancestors: Element[] = [];
        let current = flatParent(anchor);
        while (current && current !== this._document.body) {
            // The axes are read rather than the shorthand, whose serialization differs across
            // engines.
            const style = view.getComputedStyle(current);
            if (clips(style.overflowX) || clips(style.overflowY)) ancestors.push(current);
            current = flatParent(current);
        }
        this._clipping = ancestors;
        return ancestors;
    }
}
