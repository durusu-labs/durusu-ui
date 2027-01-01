import {
    afterNextRender,
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    DOCUMENT,
    effect,
    ElementRef,
    inject,
    Injector,
    input,
    isDevMode,
    output,
    signal,
    untracked,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { trackTabbableContent } from '@durusu/base/a11y';
import { getDirection } from '@durusu/base/bidi';
import { observeContent, SharedResizeObserver } from '@durusu/base/observers';
import { provideVirtualScrollable, VirtualScrollable } from '@durusu/base/scrolling';
import {
    cancelFrame,
    clamp,
    devWarning,
    durationAttribute,
    ManagedTimeout,
    nonNegativeNumberAttribute,
    oneOfAttribute,
    optionalBooleanAttribute,
    requestFrame
} from '@durusu/base/utils';
import { classMap } from '@durusu/ui/common';
import { injectScrollAreaConfig } from './scroll-area-config';
import { unnamedScrollAreaWarning } from './scroll-area-errors';
import {
    ScrollAreaButtons,
    ScrollAreaPosition,
    ScrollAreaTrackPress,
    ScrollAreaVisibility
} from './scroll-area-types';

/** Shortest thumb in pixels until the `thumb-min-length` token is read; its default. */
const DEFAULT_THUMB_MIN = 32;

/** Distance in pixels within which a position counts as at an edge. Offsets can be fractional. */
const EDGE = 1;

/** Share of the viewport a track page moves, as native bars do. */
const PAGE = 0.875;

/** Values of a wheel event's `deltaMode` that count lines and pages, not pixels. */
const LINE_MODE = 1;
const PAGE_MODE = 2;

/** Pixels a wheel's line scrolls, about a line of text. */
const WHEEL_LINE = 16;

type Axis = 'y' | 'x';

/** What is held down: a step button, by direction, or the track. */
type Held = 'up' | 'down' | 'start' | 'end' | 'track';

/** Scroll offsets and sizes of the viewport, and each track's length. */
interface Metrics {
    readonly top: number;
    readonly left: number;
    readonly scrollHeight: number;
    readonly scrollWidth: number;
    readonly clientHeight: number;
    readonly clientWidth: number;
    readonly trackHeight: number;
    readonly trackWidth: number;
}

const NO_METRICS: Metrics = {
    top: 0,
    left: 0,
    scrollHeight: 0,
    scrollWidth: 0,
    clientHeight: 0,
    clientWidth: 0,
    trackHeight: 0,
    trackWidth: 0
};

/** Length of a thumb along its track, and its offset from the track's start, in pixels. */
interface Thumb {
    readonly size: number;
    readonly offset: number;
}

/** Times the scrollbars can show, keyed by type so none can be missed. */
const VISIBILITIES: Readonly<Record<ScrollAreaVisibility, true>> = {
    hover: true,
    scroll: true,
    always: true
};

/** Step buttons a scrollbar can have. */
const BUTTONS: Readonly<Record<ScrollAreaButtons, true>> = {
    none: true,
    hover: true,
    always: true
};

/** Actions a track press can take. */
const TRACK_PRESSES: Readonly<Record<ScrollAreaTrackPress, true>> = { jump: true, page: true };

/** Transforms `scrollButtons`: the bare attribute is `'always'`, and `false` is `'none'`. */
function buttonsAttribute(
    value: ScrollAreaButtons | boolean | '' | null | undefined
): ScrollAreaButtons | undefined {
    if (value === '' || value === true) return 'always';
    if (value === false) return 'none';
    return oneOfAttribute(BUTTONS, value, 'scrollButtons');
}

/** Component that scrolls its content natively under thin scrollbars of its own. */
@Component({
    selector: 'durusu-scroll-area',
    exportAs: 'durusuScrollArea',
    templateUrl: './scroll-area.html',
    styleUrl: './scroll-area.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        '[class]': '_hostClasses()',
        // The viewport scrolls and takes focus, so the name belongs to it, not the host.
        '[attr.aria-label]': 'null',
        '[attr.aria-labelledby]': 'null'
    },
    // A virtual list inside scrolls with this viewport.
    providers: [provideVirtualScrollable(() => ScrollArea)]
})
export class ScrollArea extends VirtualScrollable {
    private readonly _config = injectScrollAreaConfig();
    private readonly _destroyRef = inject(DestroyRef);
    private readonly _document = inject(DOCUMENT);
    private readonly _injector = inject(Injector);
    private readonly _resizeObserver = inject(SharedResizeObserver);

    /** When the scrollbars show. Defaults to the config's. */
    readonly visibility = input<
        ScrollAreaVisibility | undefined,
        ScrollAreaVisibility | '' | null | undefined
    >(undefined, { transform: value => oneOfAttribute(VISIBILITIES, value, 'visibility') });

    /** Delay in milliseconds before the scrollbars fade out. Defaults to the config's. */
    readonly hideDelay = input<number | undefined, number | string | null | undefined>(undefined, {
        transform: durationAttribute
    });

    /** Whether a shadow marks each edge with more content beyond it. Defaults to the config's. */
    readonly showShadows = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { transform: optionalBooleanAttribute }
    );

    /**
     * Whether the scroll area is a tab stop when it holds nothing focusable.
     * Defaults to the config's. Turn it off inside a widget with its own keys.
     */
    readonly focusable = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        {
            transform: optionalBooleanAttribute
        }
    );

    /** Whether the scroll area stays at the bottom as content is added, while it is there. */
    readonly stickToBottom = input(false, { transform: booleanAttribute });

    /** Distance in pixels from the bottom where `reachedBottom` emits. Defaults to the config's. */
    readonly bottomThreshold = input<number | undefined, number | string | null | undefined>(
        undefined,
        { transform: nonNegativeNumberAttribute }
    );

    /** Step buttons at each end of a scrollbar. The bare attribute is `'always'`. */
    readonly scrollButtons = input<
        ScrollAreaButtons | undefined,
        ScrollAreaButtons | boolean | '' | null | undefined
    >(undefined, { transform: buttonsAttribute });

    /** Action of a track press. Defaults to the config's. */
    readonly trackPress = input<
        ScrollAreaTrackPress | undefined,
        ScrollAreaTrackPress | '' | null | undefined
    >(undefined, { transform: value => oneOfAttribute(TRACK_PRESSES, value, 'trackPress') });

    /** Accessible name of the scroll area, which makes it a region. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /** ID of the element that names the scroll area, which makes it a region. */
    readonly ariaLabelledby = input<string | undefined>(undefined, { alias: 'aria-labelledby' });

    /**
     * Emits each time the bottom comes within `bottomThreshold`,
     * and as content grows while it is still too short to scroll past it.
     */
    readonly reachedBottom = output<void>();

    private readonly _viewport = viewChild.required<ElementRef<HTMLElement>>('viewport');
    private readonly _content = viewChild.required<ElementRef<HTMLElement>>('content');
    private readonly _barY = viewChild<ElementRef<HTMLElement>>('barY');
    private readonly _barX = viewChild<ElementRef<HTMLElement>>('barX');

    private readonly _metrics = signal<Metrics>(NO_METRICS);

    /** Shortest thumb in pixels, from the `thumb-min-length` token. */
    private readonly _thumbMin = signal(DEFAULT_THUMB_MIN);

    /** Whether the scroll area is scrolling, or within the hide delay. */
    protected readonly _scrolling = signal(false);

    /** Axis whose thumb is being dragged. */
    protected readonly _dragging = signal<Axis | null>(null);

    /** Step button or track held down and repeating. */
    protected readonly _held = signal<Held | null>(null);

    /** Whether the content holds something Tab can reach, which is then the tab stop. */
    private readonly _holdsTabbable = trackTabbableContent(() => this._content().nativeElement);

    protected readonly _visibility = computed(() => this.visibility() ?? this._config.visibility);
    protected readonly _shadows = computed(() => this.showShadows() ?? this._config.showShadows);
    protected readonly _buttons = computed(
        () => this.scrollButtons() ?? this._config.scrollButtons
    );
    private readonly _trackPress = computed(() => this.trackPress() ?? this._config.trackPress);
    private readonly _hideDelay = computed(() => this.hideDelay() ?? this._config.hideDelay);
    private readonly _threshold = computed(
        () => this.bottomThreshold() ?? this._config.bottomThreshold
    );

    /** Whether the content overflows vertically. */
    protected readonly _overflowY = computed(() => {
        const metrics = this._metrics();
        return metrics.scrollHeight > metrics.clientHeight + EDGE;
    });

    /** Whether the content overflows horizontally. */
    protected readonly _overflowX = computed(() => {
        const metrics = this._metrics();
        return metrics.scrollWidth > metrics.clientWidth + EDGE;
    });

    /** Edges reached. Before layout, every edge. */
    readonly position = computed((): ScrollAreaPosition => {
        const metrics = this._metrics();
        // In RTL, `scrollLeft` runs negative, so its size is the distance from the start.
        const along = Math.abs(metrics.left);
        return {
            atTop: metrics.top <= EDGE,
            atBottom: metrics.scrollHeight - metrics.clientHeight - metrics.top <= EDGE,
            atStart: along <= EDGE,
            atEnd: metrics.scrollWidth - metrics.clientWidth - along <= EDGE
        };
    });

    /** Whether the viewport is a tab stop: it scrolls, holds nothing tabbable, and may. */
    protected readonly _tabStop = computed(
        () =>
            (this.focusable() ?? this._config.focusable) &&
            (this._overflowY() || this._overflowX()) &&
            !this._holdsTabbable()
    );

    /** Role of the viewport: a region when named. */
    protected readonly _role = computed(() =>
        this.ariaLabel() || this.ariaLabelledby() ? 'region' : null
    );

    protected readonly _thumbY = computed((): Thumb => {
        const metrics = this._metrics();
        return thumbFor(
            metrics.top,
            metrics.scrollHeight,
            metrics.clientHeight,
            metrics.trackHeight,
            this._thumbMin()
        );
    });

    protected readonly _thumbX = computed((): Thumb => {
        const metrics = this._metrics();
        // Offset from the inline start, which the stylesheet mirrors in RTL.
        return thumbFor(
            Math.abs(metrics.left),
            metrics.scrollWidth,
            metrics.clientWidth,
            metrics.trackWidth,
            this._thumbMin()
        );
    });

    protected readonly _hostClasses = computed(() => {
        const visibility = this._visibility();
        const at = this.position();
        const shadows = this._shadows();
        return classMap({
            block: 'duc-scroll-area',
            modifiers: [
                // `hover` is the stylesheet's default.
                visibility !== 'hover' && visibility,
                ['scrolling', this._scrolling()],
                ['dragging', this._dragging() !== null],
                ['buttons', this._buttons() !== 'none'],
                ['buttons-hover', this._buttons() === 'hover'],
                ['holding', this._held() !== null],
                ['shadows', shadows],
                ['more-top', shadows && this._overflowY() && !at.atTop],
                ['more-bottom', shadows && this._overflowY() && !at.atBottom],
                ['more-start', shadows && this._overflowX() && !at.atStart],
                ['more-end', shadows && this._overflowX() && !at.atEnd]
            ]
        });
    });

    private readonly _hideTimer = new ManagedTimeout();
    private readonly _repeatTimer = new ManagedTimeout();
    private _frame = 0;

    /** Pointer that holds a thumb, track or button. The moves of any other are ignored. */
    private _pointer: number | null = null;

    /** Track held for paging: its axis, direction and the pointer's place along it. */
    private _paging = { axis: 'y' as Axis, toward: 1, at: 0 };

    /** Drag in progress: its axis, start, and content pixels per screen pixel. */
    private _drag = { axis: 'y' as Axis, pointer: 0, scroll: 0, ratio: 0 };

    /** Whether the scroll area is pinned to the bottom. Only scrolling unpins it, not growth. */
    private _pinned = true;

    /** Scroll offset at the last scroll, to tell a scroll from content growing. */
    private _lastTop = 0;

    /** Whether the bottom was within the threshold at the last measure. */
    private _wasNearBottom = false;

    /** Height of the content at the last measure. */
    private _contentHeight = 0;

    private _warned = false;

    constructor() {
        super();
        afterNextRender(() => {
            // The viewport exists only once rendered, so its scrolls are listened to here.
            this.attachScrollListener();
            const viewport = this._viewport().nativeElement;
            const content = this._content().nativeElement;
            if (this.stickToBottom()) this._toBottom();
            this._measure();

            // Content can grow without a scroll; the base shares one observer for the app.
            const onResize = () => this._onResize();
            const stopViewport = this._resizeObserver.observe(viewport, onResize);
            const stopContent = this._resizeObserver.observe(content, onResize);
            this._destroyRef.onDestroy(() => {
                stopViewport();
                stopContent();
            });

            // Text or a child that changes can widen the content without resizing its box.
            this._destroyRef.onDestroy(observeContent(content, () => this._schedule()));

            // Turned on later, it sticks only where it already is at the bottom.
            effect(
                () => {
                    if (this.stickToBottom()) {
                        this._pinned = untracked(() => this.position().atBottom);
                    }
                },
                { injector: this._injector }
            );

            // A bar coming or going changes the other's track, so measure again once laid out.
            effect(
                () => {
                    this._overflowY();
                    this._overflowX();
                    this._schedule();
                },
                { injector: this._injector }
            );

            if (isDevMode()) {
                effect(
                    () => {
                        if (this._tabStop() && !this._role() && !this._warned) {
                            this._warned = true;
                            devWarning(unnamedScrollAreaWarning());
                        }
                    },
                    { injector: this._injector }
                );
            }
        });

        this._destroyRef.onDestroy(() => {
            this._hideTimer.cancel();
            this._repeatTimer.cancel();
            cancelFrame(this._document.defaultView, this._frame);
        });
    }

    /**
     * Implemented as part of `OnInit`. Does nothing; the viewport is listened to once rendered.
     * @docs-private
     */
    // Overrides `Scrollable`, whose `ngOnInit` would listen to the host.
    // eslint-disable-next-line @angular-eslint/no-empty-lifecycle-method
    override ngOnInit(): void {
        // The constructor's `afterNextRender` listens to the viewport.
    }

    /**
     * Returns the element that scrolls: the viewport.
     * @docs-private
     */
    override getElementRef(): ElementRef<HTMLElement> {
        return this._viewport();
    }

    /**
     * Measures an edge of the viewport less its scroll, for a virtual list.
     * @docs-private
     */
    override measureBoundingClientRectWithScrollOffset(
        from: 'left' | 'top' | 'right' | 'bottom'
    ): number {
        return this.viewport.getBoundingClientRect()[from] - this.measureScrollOffset(from);
    }

    /** Element that scrolls, for an `IntersectionObserver` root or a library. */
    get viewport(): HTMLElement {
        return this._viewport().nativeElement;
    }

    /** Scrolls by an amount, as `scrollBy()` does. */
    scrollBy(options: ScrollToOptions): void {
        const viewport = this.viewport;
        scrollViewport(viewport, {
            ...options,
            top: viewport.scrollTop + (options.top ?? 0),
            left: viewport.scrollLeft + (options.left ?? 0)
        });
    }

    /** Scrolls to the top. */
    scrollToTop(behavior: ScrollBehavior = 'auto'): void {
        scrollViewport(this.viewport, { top: 0, behavior });
    }

    /** Scrolls to the bottom. */
    scrollToBottom(behavior: ScrollBehavior = 'auto'): void {
        scrollViewport(this.viewport, { top: this.viewport.scrollHeight, behavior });
    }

    /**
     * Scrolls an element into view, moving this scroll area only.
     * @param element Element inside the scroll area.
     * @param options Vertical landing, as the native `block` option (default `'nearest'`), and
     *     smoothness.
     */
    scrollIntoView(
        element: Element,
        options: { block?: ScrollLogicalPosition; behavior?: ScrollBehavior } = {}
    ): void {
        const viewport = this.viewport;
        if (!viewport.contains(element)) return;
        const box = viewport.getBoundingClientRect();
        const rect = element.getBoundingClientRect();
        const scaleY = this._layoutScale('y');
        const scaleX = this._layoutScale('x');
        const top = (rect.top - box.top) * scaleY + viewport.scrollTop;
        const left = (rect.left - box.left) * scaleX + viewport.scrollLeft;
        const elementHeight = rect.height * scaleY;
        const elementWidth = rect.width * scaleX;
        const height = viewport.clientHeight;
        const width = viewport.clientWidth;
        const to: ScrollToOptions = { behavior: options.behavior ?? 'auto' };
        switch (options.block ?? 'nearest') {
            case 'start':
                to.top = top;
                break;
            case 'end':
                to.top = top + elementHeight - height;
                break;
            case 'center':
                to.top = top - (height - elementHeight) / 2;
                break;
            default:
                to.top = nearest(viewport.scrollTop, height, top, elementHeight);
        }
        // An element wider than the view shows its start, the right in RTL.
        to.left =
            elementWidth > width && this._rtl()
                ? left + elementWidth - width
                : nearest(viewport.scrollLeft, width, left, elementWidth);
        scrollViewport(viewport, to);
    }

    protected _onViewportScroll(): void {
        this._measure();
        const top = this.viewport.scrollTop;
        // At the bottom, pinned. Moved away, unpinned. Unmoved, the content grew: no change.
        if (this.position().atBottom) this._pinned = true;
        else if (Math.abs(top - this._lastTop) > EDGE) this._pinned = false;
        this._lastTop = top;
        if (this._visibility() === 'always') return;
        this._scrolling.set(true);
        this._hideTimer.cancel();
        this._hideTimer.schedule(() => this._scrolling.set(false), this._hideDelay());
    }

    /** Starts a thumb drag that follows the pointer until release. */
    protected _onThumbPointerDown(event: PointerEvent, axis: Axis): void {
        event.stopPropagation();
        if (!this._takes(event)) return;
        this._grab(event, axis);
    }

    /** Handles a track press: jumps the thumb to the pointer, or pages towards it while held. */
    protected _onTrackPointerDown(event: PointerEvent, axis: Axis): void {
        if (event.target !== event.currentTarget || !this._takes(event)) return;
        const bar = event.currentTarget as HTMLElement;
        const { from, length } = this._alongTrack(event, axis, bar);
        const thumb = axis === 'y' ? this._thumbY() : this._thumbX();
        if (this._trackPress() === 'page') {
            event.preventDefault();
            this._capture(event);
            // Direction is fixed at the press, as natively, so paging past the pointer stops.
            this._paging = { axis, toward: from < thumb.offset ? -1 : 1, at: from };
            this._hold('track', () => this._pageTowardPointer());
            return;
        }
        const viewport = this.viewport;
        const metrics = this._metrics();
        const travel = length - thumb.size;
        const fraction = travel > 0 ? clamp((from - thumb.size / 2) / travel, 0, 1) : 0;
        const range =
            axis === 'y'
                ? metrics.scrollHeight - metrics.clientHeight
                : metrics.scrollWidth - metrics.clientWidth;
        if (axis === 'y') viewport.scrollTop = fraction * range;
        // `|| 0` turns the -0 of an RTL start into 0.
        else viewport.scrollLeft = this._rtl() ? -(fraction * range) || 0 : fraction * range;
        this._grab(event, axis);
    }

    /** Handles a step button press, repeating while held. */
    protected _onButtonPointerDown(event: PointerEvent, button: Exclude<Held, 'track'>): void {
        if (!this._takes(event)) return;
        // Focus stays where it is.
        event.preventDefault();
        this._capture(event);
        const axis: Axis = button === 'up' || button === 'down' ? 'y' : 'x';
        const toward = button === 'up' || button === 'start' ? -1 : 1;
        this._hold(button, () => this._step(axis, toward * this._config.scrollStep));
    }

    /** Scrolls the content by a wheel over a scrollbar or button, which lie beside it. */
    protected _onBarWheel(event: WheelEvent, axis: Axis): void {
        // A wheel with Ctrl zooms.
        if (event.ctrlKey || event.defaultPrevented) return;
        event.preventDefault();
        const { clientHeight, clientWidth } = this._metrics();
        const unit = (page: number) =>
            event.deltaMode === LINE_MODE ? WHEEL_LINE : event.deltaMode === PAGE_MODE ? page : 1;
        const down = event.deltaY * unit(clientHeight);
        const across = event.deltaX * unit(clientWidth);
        // A wheel that turns one way scrolls the horizontal bar it is over, towards the end.
        if (axis === 'x' && !across) this.scrollBy({ left: this._rtl() ? -down : down });
        else this.scrollBy({ top: down, left: across });
    }

    /** Lets go when the pointer that holds a thumb, track or button is released. */
    protected _onRelease(event: PointerEvent): void {
        if (event.pointerId === this._pointer) this._letGo();
    }

    protected _onDragMove(event: PointerEvent): void {
        if (event.pointerId !== this._pointer) return;
        if (this._held() === 'track') {
            // Paging follows the pointer along the track.
            const bar = event.currentTarget as HTMLElement;
            this._paging.at = this._alongTrack(event, this._paging.axis, bar).from;
            return;
        }
        const axis = this._dragging();
        if (axis === null) return;
        const moved = (axis === 'y' ? event.clientY : event.clientX) - this._drag.pointer;
        const to = this._drag.scroll + moved * this._drag.ratio;
        if (axis === 'y') this.viewport.scrollTop = to;
        else this.viewport.scrollLeft = to;
    }

    /**
     * Whether a press is the main button's, and not a second finger's.
     * A primary pointer takes over from one whose release never came,
     * as when its scrollbar went away.
     */
    private _takes(event: PointerEvent): boolean {
        if (event.button !== 0 || (this._pointer !== null && !event.isPrimary)) return false;
        this._letGo();
        return true;
    }

    /** Holds a pointer to the element it pressed, until it is released. */
    private _capture(event: PointerEvent): void {
        this._pointer = event.pointerId;
        (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    }

    /** Ends a drag or a hold. */
    private _letGo(): void {
        this._pointer = null;
        this._repeatTimer.cancel();
        this._held.set(null);
        this._dragging.set(null);
    }

    /** Holds something down: runs now, after the repeat delay, then each interval. */
    private _hold(held: Held, act: () => boolean): void {
        if (!act()) return;
        this._held.set(held);
        const repeat = () => {
            if (!act()) {
                this._held.set(null);
                return;
            }
            this._repeatTimer.schedule(repeat, this._config.repeatInterval);
        };
        this._repeatTimer.schedule(repeat, this._config.repeatDelay);
    }

    /** Scrolls an axis by a distance at once. Returns `false` when already at that edge. */
    private _step(axis: Axis, distance: number): boolean {
        this._measure();
        const at = this.position();
        const stopped =
            distance < 0
                ? axis === 'y'
                    ? at.atTop
                    : at.atStart
                : axis === 'y'
                  ? at.atBottom
                  : at.atEnd;
        if (stopped) return false;
        const viewport = this.viewport;
        if (axis === 'y') viewport.scrollTop += distance;
        // In RTL, the end is the negative way.
        else viewport.scrollLeft += this._rtl() ? -distance : distance;
        this._measure();
        return true;
    }

    /** Pages towards the held pointer. Returns `false` once the thumb is under it. */
    private _pageTowardPointer(): boolean {
        this._measure();
        const { axis, toward, at } = this._paging;
        const thumb = axis === 'y' ? this._thumbY() : this._thumbX();
        const short = toward < 0 ? at < thumb.offset : at > thumb.offset + thumb.size;
        if (!short) return false;
        const metrics = this._metrics();
        const page = PAGE * (axis === 'y' ? metrics.clientHeight : metrics.clientWidth);
        return this._step(axis, toward * Math.max(this._config.scrollStep, page));
    }

    /** Returns the pointer's place along a track from its start, the right in RTL. */
    private _alongTrack(
        event: PointerEvent,
        axis: Axis,
        bar: HTMLElement
    ): { from: number; length: number } {
        const track = bar.getBoundingClientRect();
        const scale = this._layoutScale(axis);
        if (axis === 'y') {
            return { from: (event.clientY - track.top) * scale, length: track.height * scale };
        }
        const from = this._rtl() ? track.right - event.clientX : event.clientX - track.left;
        return { from: from * scale, length: track.width * scale };
    }

    /** Layout pixels in a screen pixel, which a panel scaling in or a zoomed canvas changes. */
    private _layoutScale(axis: Axis): number {
        const viewport = this.viewport;
        const box = viewport.getBoundingClientRect();
        const scale =
            axis === 'y' ? viewport.offsetHeight / box.height : viewport.offsetWidth / box.width;
        return Number.isFinite(scale) && scale > 0 ? scale : 1;
    }

    /** Whether the layout is right to left. */
    private _rtl(): boolean {
        return getDirection(this.viewport) === 'rtl';
    }

    /** Captures the pointer for a drag, scrolling the content's distance per pixel moved. */
    private _grab(event: PointerEvent, axis: Axis): void {
        event.preventDefault();
        const viewport = this.viewport;
        const metrics = this._metrics();
        const thumb = axis === 'y' ? this._thumbY() : this._thumbX();
        const track = axis === 'y' ? metrics.trackHeight : metrics.trackWidth;
        const range =
            axis === 'y'
                ? metrics.scrollHeight - metrics.clientHeight
                : metrics.scrollWidth - metrics.clientWidth;
        const travel = track - thumb.size;
        this._drag = {
            axis,
            pointer: axis === 'y' ? event.clientY : event.clientX,
            scroll: axis === 'y' ? viewport.scrollTop : viewport.scrollLeft,
            ratio: travel > 0 ? (range / travel) * this._layoutScale(axis) : 0
        };
        this._capture(event);
        this._dragging.set(axis);
    }

    /** Keeps to the bottom and measures, after a change of size or content. */
    private _onResize(): void {
        if (this.stickToBottom() && this._pinned) this._toBottom();
        this._readThumbMin();
        this._measure();
    }

    /** Measures once on the next frame, however many changes asked. */
    private _schedule(): void {
        this._frame ||= requestFrame(this._document.defaultView, () => {
            this._frame = 0;
            this._onResize();
        });
    }

    private _toBottom(): void {
        const viewport = this.viewport;
        viewport.scrollTop = viewport.scrollHeight;
        this._lastTop = viewport.scrollTop;
    }

    /** Reads `thumb-min-length` from a drawn thumb on resize or bar change, not every scroll. */
    private _readThumbMin(): void {
        const barY = this._barY()?.nativeElement.firstElementChild;
        const barX = this._barX()?.nativeElement.firstElementChild;
        const thumb = barY ?? barX;
        if (!thumb) return;
        const style = getComputedStyle(thumb);
        const min = parseFloat(barY ? style.minHeight : style.minWidth);
        if (Number.isFinite(min) && min > 0) this._thumbMin.set(min);
    }

    private _measure(): void {
        const viewport = this.viewport;
        this._metrics.set({
            top: viewport.scrollTop,
            left: viewport.scrollLeft,
            scrollHeight: viewport.scrollHeight,
            scrollWidth: viewport.scrollWidth,
            clientHeight: viewport.clientHeight,
            clientWidth: viewport.clientWidth,
            trackHeight: this._barY()?.nativeElement.clientHeight ?? viewport.clientHeight,
            trackWidth: this._barX()?.nativeElement.clientWidth ?? viewport.clientWidth
        });
        // A thumb whose bar is gone is let go: its release never comes.
        const dragging = this._dragging();
        if (dragging && !(dragging === 'y' ? this._overflowY() : this._overflowX())) this._letGo();
        this._checkBottom();
    }

    /** Emits `reachedBottom` when the bottom arrives. */
    private _checkBottom(): void {
        const { scrollHeight, clientHeight, top } = this._metrics();
        const range = scrollHeight - clientHeight;
        const threshold = Math.max(EDGE, this._threshold());
        const contentHeight = this._content().nativeElement.offsetHeight;
        // Content still too short to scroll the bottom away grew: its new bottom is reached too.
        const stillShort = range <= threshold && contentHeight > this._contentHeight;
        const near = range - top <= threshold;
        if (near && (!this._wasNearBottom || stillShort)) this.reachedBottom.emit();
        this._wasNearBottom = near;
        this._contentHeight = contentHeight;
    }
}

/** Returns a thumb sized and placed by the content's share in view, within `min` and its track. */
function thumbFor(
    scrolled: number,
    total: number,
    inView: number,
    track: number,
    min: number
): Thumb {
    if (total <= inView + EDGE || inView === 0) return { size: 0, offset: 0 };
    const length = track > 0 ? track : inView;
    const size = Math.min(length, Math.max(min, (inView / total) * length));
    const travel = length - size;
    return { size, offset: clamp((scrolled / (total - inView)) * travel, 0, travel) };
}

/** Scrolls an element with `scrollTo()` where it has one, else by its offsets. */
function scrollViewport(element: HTMLElement, options: ScrollToOptions): void {
    if (typeof element.scrollTo === 'function') {
        element.scrollTo(options);
        return;
    }
    if (options.top !== undefined) element.scrollTop = options.top;
    if (options.left !== undefined) element.scrollLeft = options.left;
}

/** Returns the scroll position that shows a span, moving as little as possible. */
function nearest(scroll: number, size: number, start: number, length: number): number {
    if (start < scroll || length > size) return start;
    if (start + length > scroll + size) return start + length - size;
    return scroll;
}
