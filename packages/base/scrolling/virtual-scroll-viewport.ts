import {
    afterNextRender,
    booleanAttribute,
    ChangeDetectionStrategy,
    ChangeDetectorRef,
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    forwardRef,
    inject,
    InjectionToken,
    Injector,
    input,
    OnDestroy,
    OnInit,
    output,
    signal,
    untracked,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { getDirection } from '@durusu/base/bidi';
import { SharedResizeObserver } from '@durusu/base/observers';
import { cancelFrame, Listeners, ManagedTimeout, requestFrame, valueOr } from '@durusu/base/utils';
import { ExtendedScrollToOptions } from './scrollable';
import { VirtualScrollRepeater } from './virtual-scroll-repeater';
import { injectVirtualScrollStrategy, ListRange } from './virtual-scroll-strategy';
import { injectVirtualScrollable, VirtualScrollable } from './virtual-scrollable';

/** Milliseconds to wait for resizing to pause, as dragging a window resizes it continuously. */
const RESIZE_DEBOUNCE_TIME = 20;

/** Whether two ranges are the same. */
function rangesEqual(first: ListRange, second: ListRange): boolean {
    return first.start === second.start && first.end === second.end;
}

/** Creates the error thrown when a second repeater attaches to a viewport. */
export function getViewportAlreadyAttachedError(): Error {
    return Error(
        '[durusu-virtual-scroll-viewport] The viewport is already attached to a repeater. Put ' +
            'one `*durusuVirtualFor` in each viewport.'
    );
}

/** Injection token that provides the virtual scroll viewport around a repeater. */
const VIRTUAL_SCROLL_VIEWPORT = new InjectionToken<VirtualScrollViewport>('VirtualScrollViewport');

/**
 * Gets the virtual scroll viewport around the current element, or null when there is none.
 * @docs-private
 */
export function injectVirtualScrollViewport(): VirtualScrollViewport | null {
    return inject(VIRTUAL_SCROLL_VIEWPORT, { optional: true, skipSelf: true });
}

/**
 * Component that renders only the visible part of a long list,
 * as `*durusuVirtualFor` repeats it.
 */
@Component({
    selector: 'durusu-virtual-scroll-viewport',
    templateUrl: './virtual-scroll-viewport.html',
    styleUrl: './virtual-scroll-viewport.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        class: 'dub-virtual-scroll-viewport',
        '[class.dub-virtual-scroll-orientation-horizontal]': 'orientation() === "horizontal"',
        '[class.dub-virtual-scroll-orientation-vertical]': 'orientation() !== "horizontal"'
    },
    providers: [
        {
            provide: VIRTUAL_SCROLL_VIEWPORT,
            useExisting: forwardRef(() => VirtualScrollViewport)
        }
    ]
})
export class VirtualScrollViewport extends VirtualScrollable implements OnInit, OnDestroy {
    private _changeDetectorRef = inject(ChangeDetectorRef);
    private _injector = inject(Injector);
    private _destroyRef = inject(DestroyRef);
    private _scrollStrategy = injectVirtualScrollStrategy();
    private _resizeObserver = inject(SharedResizeObserver);

    /** The scrolling container, which is the window, an ancestor or the viewport itself. */
    scrollable: VirtualScrollable = injectVirtualScrollable() ?? this;

    /** The direction the viewport scrolls in. */
    readonly orientation = input('vertical', {
        transform: valueOr<'horizontal' | 'vertical'>('vertical')
    });

    /** Whether items stay rendered once they have scrolled out of view. */
    readonly appendOnly = input(false, { transform: booleanAttribute });

    /** Emits the index of the first visible item when it changes. */
    readonly scrolledIndexChange = output<number>();

    private readonly _contentWrapper = viewChild<ElementRef<HTMLElement>>('contentWrapper');

    /** Emits when the rendered range changes. */
    readonly renderedRangeChanges = new Listeners<ListRange>();

    private readonly _totalContentSize = signal(0);

    /**
     * The width of the spacer, which is blank unless the viewport is horizontal.
     * @docs-private
     */
    readonly _totalContentWidth = computed(() =>
        this.orientation() === 'horizontal' ? `${this._totalContentSize()}px` : ''
    );

    /**
     * The height of the spacer, which is blank when the viewport is horizontal.
     * @docs-private
     */
    readonly _totalContentHeight = computed(() =>
        this.orientation() === 'horizontal' ? '' : `${this._totalContentSize()}px`
    );

    private _renderedContentTransform: string | undefined;
    private _renderedRange: ListRange = { start: 0, end: 0 };
    private _dataLength = 0;
    private _viewportSize = 0;
    private _repeater: VirtualScrollRepeater<unknown> | null = null;
    private _renderedContentOffset = 0;
    /** Whether a flush is queued, which gathers the many writes of one scroll into one. */
    private _changeDetectionPending = false;
    private _runAfterChangeDetection: (() => void)[] = [];
    private _isDestroyed = false;
    private _scrollFrame = 0;
    private _stopScroll: (() => void) | undefined;
    private _stopData: (() => void) | undefined;
    private _stopResize: (() => void) | undefined;
    private readonly _resizeTimer = new ManagedTimeout();
    private readonly _onResize = () =>
        this._resizeTimer.schedule(() => this.checkViewportSize(), RESIZE_DEBOUNCE_TIME);

    constructor() {
        super();
        this._watchAxisAndDirection();

        // With no other scrolling container, the viewport scrolls itself.
        if (this.scrollable === this) {
            this.elementRef.nativeElement.classList.add('dub-virtual-scrollable');
        }

        // The strategy emits the index, and the viewport passes it to a real output, so that
        // consumers get what an output brings, such as `outputToObservable`.
        this._destroyRef.onDestroy(
            this._scrollStrategy.scrolledIndexChange.listen(index =>
                this.scrolledIndexChange.emit(index)
            )
        );
    }

    /**
     * Implemented as part of `OnInit`.
     * @docs-private
     */
    override ngOnInit(): void {
        if (this.scrollable === this) {
            super.ngOnInit();
        }

        // This waits for the render rather than a microtask,
        // since microtasks run before layout, so a viewport shown in this cycle
        // would measure as having no size.
        afterNextRender(
            () => {
                if (this._isDestroyed) return;
                this._measureViewportSize();
                this._scrollStrategy.attach(this);

                // Scroll events are gathered into one update a frame.
                this._stopScroll = this.scrollable.elementScrolled().listen(() => {
                    if (this._scrollFrame) return;
                    this._scrollFrame = requestFrame(this._view(), () => {
                        this._scrollFrame = 0;
                        this._scrollStrategy.onContentScrolled();
                    });
                });
                // The starting position is handled as a first scroll would be.
                this._scrollStrategy.onContentScrolled();

                this._observeResize();
                this._markChangeDetectionNeeded();
            },
            { injector: this._injector }
        );
    }

    /**
     * Implemented as part of `OnDestroy`.
     * @docs-private
     */
    override ngOnDestroy(): void {
        this._isDestroyed = true;
        this.detach();
        this._scrollStrategy.detach();
        this._stopScroll?.();
        cancelFrame(this._view(), this._scrollFrame);
        this._scrollFrame = 0;
        this._resizeTimer.cancel();
        this._stopResize?.();
        this._stopResize = undefined;
        this.elementRef.nativeElement.ownerDocument.defaultView?.removeEventListener(
            'resize',
            this._onResize
        );
        this.renderedRangeChanges.clear();
        super.ngOnDestroy();
    }

    /** Attaches the repeater whose items the viewport renders. */
    attach(repeater: VirtualScrollRepeater<unknown>): void {
        if (this._repeater) {
            throw getViewportAlreadyAttachedError();
        }
        this._repeater = repeater;
        const onData = (data: readonly unknown[]) => {
            if (data.length !== this._dataLength) {
                this._dataLength = data.length;
                this._scrollStrategy.onDataLengthChanged();
            }
            // The flush is queued, as attaching can happen before the viewport's view exists.
            this._markChangeDetectionNeeded();
        };
        this._stopData = repeater.dataChanges.listen(onData);
        onData(repeater.data);
    }

    /** Detaches the repeater, and sizes the content for no items. */
    detach(): void {
        this._repeater = null;
        this._stopData?.();
        this._stopData = undefined;
        // Otherwise the viewport would go on reporting items it can no longer render, and the
        // spacer would stay sized for them.
        if (this._dataLength !== 0) {
            this._dataLength = 0;
            this._scrollStrategy.onDataLengthChanged();
        }
    }

    /** Gets the number of items. */
    getDataLength(): number {
        return this._dataLength;
    }

    /** Gets the visible size of the scrolling container, in pixels, along the orientation. */
    getViewportSize(): number {
        return this._viewportSize;
    }

    /** Gets the range of items rendered. */
    getRenderedRange(): ListRange {
        return this._renderedRange;
    }

    /**
     * Implemented as part of `VirtualScrollable`.
     * @docs-private
     */
    override measureBoundingClientRectWithScrollOffset(
        from: 'left' | 'top' | 'right' | 'bottom'
    ): number {
        return this.getElementRef().nativeElement.getBoundingClientRect()[from];
    }

    /** Sets the size, in pixels, of every item together, rendered or not. */
    setTotalContentSize(size: number): void {
        // A signal is set, so the spacer's bindings schedule their own check.
        this._totalContentSize.set(size);
    }

    /** Sets the range of items to render. */
    setRenderedRange(range: ListRange): void {
        if (!rangesEqual(this._renderedRange, range)) {
            if (this.appendOnly()) {
                range = { start: 0, end: Math.max(this._renderedRange.end, range.end) };
            }
            this._renderedRange = range;
            this.renderedRangeChanges.emit(range);
            this._markChangeDetectionNeeded(() => this._scrollStrategy.onContentRendered());
        }
    }

    /** Gets the offset, in pixels, of the rendered items from the start of the content. */
    getOffsetToRenderedContentStart(): number {
        return this._renderedContentOffset;
    }

    /** Sets the offset, in pixels, of the rendered items from the start of the content. */
    setRenderedContentOffset(offset: number): void {
        const applied = this.appendOnly() ? 0 : offset;
        const axis = this.orientation() === 'horizontal' ? 'X' : 'Y';
        const axisDirection = axis === 'X' && this._isRtlViewport() ? -1 : 1;
        const transform = `translate${axis}(${axisDirection * applied}px)`;
        this._renderedContentOffset = applied;
        if (this._renderedContentTransform !== transform) {
            this._renderedContentTransform = transform;
            // The transform is applied now rather than at the next flush.
            this._applyContentTransform();
            this._markChangeDetectionNeeded(() => this._scrollStrategy.onRenderedOffsetChanged());
        }
    }

    /** Scrolls to an offset, in pixels, from the start of the viewport. */
    scrollToOffset(offset: number, behavior: ScrollBehavior = 'auto'): void {
        const options: ExtendedScrollToOptions = { behavior };
        if (this.orientation() === 'horizontal') {
            options.start = offset;
        } else {
            options.top =
                offset + (this.scrollable === this ? 0 : this.measureViewportOffset('top'));
        }
        this.scrollable.scrollTo(options);
    }

    /** Scrolls to an item. */
    scrollToIndex(index: number, behavior: ScrollBehavior = 'auto'): void {
        this._scrollStrategy.scrollToIndex(index, behavior);
    }

    /** Measures how far the content is scrolled from an edge of the viewport. */
    override measureScrollOffset(
        from?: 'top' | 'left' | 'right' | 'bottom' | 'start' | 'end'
    ): number {
        const edge = from ?? (this.orientation() === 'horizontal' ? 'start' : 'top');
        const measure =
            this.scrollable === this
                ? (side: NonNullable<typeof from>) => super.measureScrollOffset(side)
                : (side: NonNullable<typeof from>) => this.scrollable.measureScrollOffset(side);
        return Math.max(0, measure(edge) - this.measureViewportOffset());
    }

    /** Measures the offset of the viewport from its scrolling container. */
    measureViewportOffset(from?: 'top' | 'left' | 'right' | 'bottom' | 'start' | 'end'): number {
        let fromRect: 'left' | 'top' | 'right' | 'bottom';
        const isRtl = this._isRtlViewport();
        if (from === 'start') {
            fromRect = isRtl ? 'right' : 'left';
        } else if (from === 'end') {
            fromRect = isRtl ? 'left' : 'right';
        } else if (from) {
            fromRect = from;
        } else {
            fromRect = this.orientation() === 'horizontal' ? 'left' : 'top';
        }
        const scrollerRect = this.scrollable.measureBoundingClientRectWithScrollOffset(fromRect);
        const viewportRect = this.elementRef.nativeElement.getBoundingClientRect()[fromRect];
        return viewportRect - scrollerRect;
    }

    /** Measures the size, in pixels, of every rendered item together. */
    measureRenderedContentSize(): number {
        const contentElement = this._contentWrapper()?.nativeElement;
        if (!contentElement) return 0;
        return this.orientation() === 'horizontal'
            ? contentElement.offsetWidth
            : contentElement.offsetHeight;
    }

    /** Measures the size, in pixels, of a range of items. */
    measureRangeSize(range: ListRange): number {
        if (!this._repeater) return 0;
        return this._repeater.measureRangeSize(range, this.orientation());
    }

    /** Measures the viewport again and renders for its size, as after it is resized. */
    checkViewportSize(): void {
        if (this._isDestroyed) return;
        this._measureViewportSize();
        this._scrollStrategy.onDataLengthChanged();
    }

    /** Measures again when the scrolling container is resized. */
    private _observeResize(): void {
        const element = this.scrollable.getElementRef().nativeElement;
        if (typeof ResizeObserver !== 'undefined') {
            // An observer also catches a container resized without the window.
            this._stopResize = this._resizeObserver.observe(element, this._onResize);
            return;
        }
        element.ownerDocument.defaultView?.addEventListener('resize', this._onResize);
    }

    /** Measures the visible size of the scrolling container. */
    private _measureViewportSize(): void {
        this._viewportSize = this.scrollable.measureViewportSize(this.orientation());
    }

    /** Queues a flush in a microtask, unless one is queued. */
    private _markChangeDetectionNeeded(runAfter?: () => void): void {
        if (runAfter) {
            this._runAfterChangeDetection.push(runAfter);
        }
        if (this._changeDetectionPending) return;
        this._changeDetectionPending = true;
        queueMicrotask(() => {
            // This is cleared before the flush.
            this._changeDetectionPending = false;
            this._doChangeDetection();
        });
    }

    /** Applies the transform, marks the viewport for checking, and runs the queued functions. */
    private _doChangeDetection(): void {
        if (this._isDestroyed) return;

        // `attach` can run while the host's template is being created, before the viewport has a
        // view.
        if (!this._contentWrapper()) {
            afterNextRender(() => this._markChangeDetectionNeeded(), {
                injector: this._injector
            });
            return;
        }

        // `setRenderedContentOffset` has usually applied it already.
        this._applyContentTransform();
        // The items are projected in, so checking starts above the projection.
        this._changeDetectorRef.markForCheck();

        const runAfter = this._runAfterChangeDetection;
        this._runAfterChangeDetection = [];
        if (!runAfter.length) return;
        // A frame is used rather than `afterNextRender`, which runs after layout,
        // and a scroll causes no Angular render to wait for.
        requestFrame(this._view(), () => {
            if (this._isDestroyed) return;
            for (const callback of runAfter) callback();
        });
    }

    private _view(): Window | null {
        return this.elementRef.nativeElement.ownerDocument.defaultView;
    }

    /** Applies the transform that offsets the rendered items. */
    private _applyContentTransform(): void {
        const wrapper = this._contentWrapper();
        if (wrapper) {
            wrapper.nativeElement.style.transform = this._renderedContentTransform ?? '';
        }
    }

    /** Applies the offset again when the orientation or the layout direction changes. */
    private _watchAxisAndDirection(): void {
        effect(
            () => {
                this.orientation();
                untracked(() => this.setRenderedContentOffset(this._renderedContentOffset));
            },
            { injector: this._injector }
        );
    }

    /** Whether the layout is right to left. */
    private _isRtlViewport(): boolean {
        return getDirection(this.getElementRef().nativeElement) === 'rtl';
    }
}
