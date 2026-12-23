import { Directive, ElementRef, inject, OnDestroy, OnInit } from '@angular/core';
import { getDirection } from '@durusu/base/bidi';
import { Listeners } from '@durusu/base/utils';

type _Without<T> = { [P in keyof T]?: never };
type _XOR<T, U> = (_Without<T> & U) | (_Without<U> & T);
type _Top = { top?: number };
type _Bottom = { bottom?: number };
type _Left = { left?: number };
type _Right = { right?: number };
type _Start = { start?: number };
type _End = { end?: number };
type _XAxis = _XOR<_XOR<_Left, _Right>, _XOR<_Start, _End>>;
type _YAxis = _XOR<_Top, _Bottom>;

/** Options for `Scrollable.scrollTo`, which are `ScrollToOptions` with offsets from any edge. */
export type ExtendedScrollToOptions = _XAxis & _YAxis & ScrollOptions;

/** Directive that marks an element as a scrolling container. */
@Directive({
    selector: '[durusuScrollable]'
})
export class Scrollable implements OnInit, OnDestroy {
    /** The host element. */
    protected elementRef = inject<ElementRef<HTMLElement>>(ElementRef);

    /** The layout direction, if one is provided. */

    /** The target of the scroll listener, set once a subclass has finished constructing. */
    private _scrollElement: HTMLElement | Document | undefined;

    private readonly _elementScrolled = new Listeners<Event>();
    private readonly _onScroll = (event: Event) => this._elementScrolled.emit(event);

    /**
     * Implemented as part of `OnInit`.
     * @docs-private
     */
    ngOnInit(): void {
        this.attachScrollListener();
    }

    /**
     * Implemented as part of `OnDestroy`.
     * @docs-private
     */
    ngOnDestroy(): void {
        this.detachScrollListener();
        this._elementScrolled.clear();
    }

    /** Starts listening to the scrolling element's scrolls. */
    protected attachScrollListener(): void {
        if (this._scrollElement) return;
        this._scrollElement = this.resolveScrollElement();
        this._scrollElement.addEventListener('scroll', this._onScroll, { passive: true });
    }

    /** Stops listening to the scrolling element's scrolls. */
    protected detachScrollListener(): void {
        this._scrollElement?.removeEventListener('scroll', this._onScroll);
        this._scrollElement = undefined;
    }

    /** Gets what the scroll listener is added to, usually the scrolling element. */
    protected resolveScrollElement(): HTMLElement | Document {
        return this.getElementRef().nativeElement;
    }

    /** Gets the listeners called each time the element scrolls. */
    elementScrolled(): Listeners<Event> {
        return this._elementScrolled;
    }

    /** Gets the element that scrolls. A subclass overrides it to scroll another element. */
    getElementRef(): ElementRef<HTMLElement> {
        return this.elementRef;
    }

    /** Scrolls the element to offsets from its edges. */
    scrollTo(options: ExtendedScrollToOptions): void {
        const element = this.getElementRef().nativeElement;
        const isRtl = this._isRtl();

        // The options are read into locals, as the parameter's type cannot be written to.
        let left = options.left ?? (isRtl ? options.end : options.start);
        let right = options.right ?? (isRtl ? options.start : options.end);
        let top = options.top;

        if (options.bottom != null) {
            top = element.scrollHeight - element.clientHeight - options.bottom;
        }

        if (isRtl) {
            // In a right to left layout, `scrollLeft` is 0 at the right edge, and negative towards
            // the left.
            if (left != null) {
                right = element.scrollWidth - element.clientWidth - left;
            }
            left = right != null ? -right : undefined;
        } else if (right != null) {
            left = element.scrollWidth - element.clientWidth - right;
        }

        this._applyScrollToOptions({
            ...(options.behavior !== undefined ? { behavior: options.behavior } : {}),
            ...(top !== undefined ? { top } : {}),
            ...(left !== undefined ? { left } : {})
        });
    }

    /** Measures how far the element is scrolled from one of its edges. */
    measureScrollOffset(from: 'top' | 'left' | 'right' | 'bottom' | 'start' | 'end'): number {
        const element = this.getElementRef().nativeElement;
        if (from === 'top') {
            return element.scrollTop;
        }
        if (from === 'bottom') {
            return element.scrollHeight - element.clientHeight - element.scrollTop;
        }

        const isRtl = this._isRtl();
        let edge: 'left' | 'right';
        if (from === 'start') {
            edge = isRtl ? 'right' : 'left';
        } else if (from === 'end') {
            edge = isRtl ? 'left' : 'right';
        } else {
            edge = from;
        }

        if (isRtl) {
            // In a right to left layout, `scrollLeft` runs from minus the scroll range at the left
            // edge to 0 at the right edge.
            return edge === 'left'
                ? element.scrollLeft + element.scrollWidth - element.clientWidth
                : -element.scrollLeft;
        }
        return edge === 'left'
            ? element.scrollLeft
            : element.scrollWidth - element.clientWidth - element.scrollLeft;
    }

    /** Scrolls the element, setting its scroll offsets where it has no `scrollTo`. */
    private _applyScrollToOptions(options: ScrollToOptions): void {
        const element = this.getElementRef().nativeElement;
        if (typeof element.scrollTo === 'function') {
            element.scrollTo(options);
        } else {
            if (options.top != null) element.scrollTop = options.top;
            if (options.left != null) element.scrollLeft = options.left;
        }
    }

    /** Whether the layout is right to left. */
    private _isRtl(): boolean {
        return getDirection(this.getElementRef().nativeElement) === 'rtl';
    }
}
