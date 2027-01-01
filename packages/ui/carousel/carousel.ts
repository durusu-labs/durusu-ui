import {
    afterNextRender,
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChildren,
    DestroyRef,
    DOCUMENT,
    effect,
    ElementRef,
    forwardRef,
    inject,
    Injector,
    input,
    isDevMode,
    model,
    output,
    PLATFORM_ID,
    Signal,
    signal,
    untracked,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { isPlatformBrowser, NgTemplateOutlet } from '@angular/common';
import {
    clamp,
    devWarning,
    drawnScale,
    ManagedTimeout,
    optionalBooleanAttribute,
    StylesRegistry
} from '@durusu/base/utils';
import { _A11yStylesLoader, IdGenerator, trackTabbableContent } from '@durusu/base/a11y';
import { SharedResizeObserver } from '@durusu/base/observers';
import { MotionService, resolveEasing, resolveTime } from '@durusu/base/motion';
import { getDirection } from '@durusu/base/bidi';
import { isElement } from '@durusu/base/platform';
import { IconButton } from '@durusu/ui/button';
import { Orientation, classMap, orientationAttribute } from '@durusu/ui/common';
import { injectCarouselConfig, injectCarouselLabels } from './carousel-config';
import { unnamedCarouselWarning } from './carousel-errors';
import {
    atWidth,
    distance,
    loopStarts,
    nearest,
    pageOf,
    pageStarts,
    placeOf,
    reachOf,
    rotationFor,
    seamless,
    shorter,
    step,
    within
} from './carousel-layout';
import {
    CAROUSEL_MOTION_TOKENS,
    easingCurve,
    Glide,
    glide,
    moveDuration,
    rubberBand,
    VelocityTracker
} from './carousel-motion';
import { CarouselIndicator } from './carousel-slots';
import { CarouselSlide } from './carousel-slide';
import {
    CarouselAlign,
    carouselAlignAttribute,
    carouselAutoplayAttribute,
    carouselCountAttribute,
    carouselEffectAttribute,
    carouselIndicatorsAttribute,
    carouselNavigationAttribute,
    CarouselBreakpoints,
    CarouselEffect,
    CarouselIndicators,
    CarouselMoveSource,
    CarouselNavigation,
    CarouselRef,
    CarouselSlideChange,
    CarouselSlidesPerView,
    DURUSU_CAROUSEL,
    slidesPerViewAttribute
} from './carousel-types';

/** Selector for controls that keep their own pointer and arrow key handling. */
const OWN_KEYS_AND_POINTER =
    'input, textarea, select, [contenteditable=""], [contenteditable="true"], ' +
    '[role="slider"], [role="spinbutton"], [role="listbox"], [role="grid"], [role="tablist"]';

/** Measured rest positions of the slides along the scroll axis. */
interface Geometry {
    /** Scroll position at which each slide rests, clamped to the scroll range. */
    readonly targets: readonly number[];
    /** Unclamped start of each slide along the scroll. */
    readonly starts: readonly number[];
    /** Untransformed size of each slide along the axis. */
    readonly sizes: readonly number[];
    readonly maxScroll: number;
    /** Size of the viewport along the axis. */
    readonly viewportSize: number;
    /** Slide laid out first when measured; 0 unless a seamless loop reordered them. */
    readonly first: number;
    /** Whether the slides ran right to left. */
    readonly rtl: boolean;
}

/** Direction a move scrolls: forward, back, the shorter way round, or straight to the slide. */
type Travel = 1 | -1 | 'nearest' | 'direct';

/** Fallback move duration when the token can't be read. */
const MOVE_FALLBACK_MS = 600;

/** Length of a frame at 60 frames per second. */
const FRAME_MS = 1000 / 60;

/** Distance a pointer travels before a drag starts, and before a drag advances a slide. */
const DRAG_THRESHOLD_PX = 6;
const FLING_PX = 40;
/** Release speed, in pixels per millisecond, past which a drag advances a slide. */
const FLING_VELOCITY = 0.3;
/** Time over which a released drag's speed projects its landing point. */
const THROW_MS = 250;

/** Mouse drag, or swipe in the fade effect. */
interface Gesture {
    readonly pointerId: number;
    readonly startX: number;
    readonly startY: number;
    /** Scroll position at the start, from the scroll start in any direction. */
    readonly position: number;
    /** Ratio of the viewport's drawn size to its layout size. */
    readonly scale: number;
    readonly startIndex: number;
    moved: boolean;
}

/** Component that shows slides one view at a time, scrolled or faded. */
@Component({
    selector: 'durusu-carousel',
    exportAs: 'durusuCarousel',
    imports: [NgTemplateOutlet, IconButton],
    templateUrl: './carousel.html',
    styleUrl: './carousel.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    providers: [{ provide: DURUSU_CAROUSEL, useExisting: forwardRef(() => Carousel) }],
    host: {
        '[class]': '_hostClasses()',
        // `align` is also a legacy HTML attribute.
        '[attr.align]': 'null',
        role: 'region',
        '[attr.aria-roledescription]': '_labels.carousel',
        '[style.--_per-view]': "_perView() === 'auto' ? null : _perView()",
        '[style.--_autoplay-duration]': "_interval() ? _interval() + 'ms' : null",
        '(pointerenter)': '_onHover($event, true)',
        '(pointerleave)': '_onHover($event, false)',
        '(focusin)': '_onFocusIn($event)',
        '(focusout)': '_onFocusOut($event)',
        '(keydown)': '_onKeydown($event)'
    }
})
export class Carousel implements CarouselRef {
    /** Classes on the host. */
    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-carousel',
            modifiers: [
                this._vertical() ? 'vertical' : 'horizontal',
                this._effect(),
                ['center', this._align() === 'center'],
                ['auto', this._perView() === 'auto'],
                ['peek', this._peek()],
                ['auto-height', this.autoHeight()],
                ['one-by-one', this._oneByOne()],
                this._navigation() !== 'none' && `navigation-${this._navigation()}`,
                ['draggable', this._draggable()],
                ['dragging', this._dragging()],
                ['autoplay', this._hasRotation()],
                ['rotating', this.rotating()],
                ['stopped', this._hasRotation() && this._stopped()]
            ]
        })
    );

    private readonly _host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _injector = inject(Injector);
    private readonly _document = inject(DOCUMENT);
    private readonly _isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
    private readonly _animations = inject(MotionService);
    private readonly _config = injectCarouselConfig();
    protected readonly _labels = injectCarouselLabels();

    /** Number of slides in view, possibly fractional, or `'auto'`. */
    readonly slidesPerView = input<
        CarouselSlidesPerView,
        CarouselSlidesPerView | string | null | undefined
    >(1, { transform: slidesPerViewAttribute });

    /** Number of slides a move advances. Defaults to the whole slides in view. */
    readonly slidesPerMove = input<number | undefined, number | string | null | undefined>(
        undefined,
        { transform: value => carouselCountAttribute(value, 1) }
    );

    /** Settings keyed by the carousel's own width. */
    readonly breakpoints = input<CarouselBreakpoints | null>(null);

    /** Edge at which a slide comes to rest. */
    readonly align = input<CarouselAlign, CarouselAlign | null | undefined>('start', {
        transform: carouselAlignAttribute
    });

    /** Direction in which the slides run. Defaults to the config's value. */
    readonly orientation = input<Orientation | undefined, Orientation | null | undefined>(
        undefined,
        { transform: orientationAttribute }
    );

    /** How one slide gives way to the next. Defaults to the config's value. */
    readonly effect = input<CarouselEffect | undefined, CarouselEffect | null | undefined>(
        undefined,
        { transform: carouselEffectAttribute }
    );

    /** Whether the slides continue round from the last to the first. */
    readonly loop = input(false, { transform: booleanAttribute });

    /** Whether moving past either end rewinds to the other end. */
    readonly rewind = input(false, { transform: booleanAttribute });

    /** Autoplay interval in milliseconds. Bare, the config's interval. */
    readonly autoplay = input<number | true, number | string | boolean | null | undefined>(0, {
        transform: carouselAutoplayAttribute
    });

    /** Placement of the previous and next buttons. Defaults to the config's value. */
    readonly navigation = input<
        CarouselNavigation | undefined,
        CarouselNavigation | null | undefined
    >(undefined, { transform: carouselNavigationAttribute });

    /** Position indicator under the slides. Defaults to the config's value. */
    readonly indicators = input<
        CarouselIndicators | undefined,
        CarouselIndicators | null | undefined
    >(undefined, { transform: carouselIndicatorsAttribute });

    /** Whether the mouse can drag the slides. Defaults to the config's value. */
    readonly mouseDrag = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { transform: optionalBooleanAttribute }
    );

    /** Whether the edge of the next slide shows. Defaults to the config's value. */
    readonly peek = input<boolean | undefined, boolean | string | null | undefined>(undefined, {
        transform: optionalBooleanAttribute
    });

    /** Whether the height follows the slides in view rather than the tallest slide. */
    readonly autoHeight = input(false, { transform: booleanAttribute });

    /** Number of slides either side of the view that render lazy content early. */
    readonly preload = input<number | undefined, number | string | null | undefined>(undefined, {
        transform: value => carouselCountAttribute(value, 0)
    });

    /** Index of the slide at rest. Supports two-way binding. */
    readonly index = model(0);

    /** Emits once a move settles on a new slide. */
    readonly slideChange = output<CarouselSlideChange>();

    /** Emits when autoplay starts or stops playing. */
    readonly rotationChange = output<boolean>();

    protected readonly _slides = contentChildren(CarouselSlide);
    // Filtered below so that carousels nested in a slide keep their own.
    private readonly _indicatorTemplates = contentChildren(CarouselIndicator, {
        descendants: true
    });
    protected readonly _indicatorTemplate = computed(() =>
        this._indicatorTemplates().find(indicator => indicator._carousel === this)
    );
    private readonly _viewport = viewChild.required<ElementRef<HTMLElement>>('viewport');
    private readonly _indicatorList = viewChild<ElementRef<HTMLElement>>('indicatorList');

    /** @docs-private */
    readonly _slideRole = this._labels.slide;
    protected readonly _viewportId = `${inject(IdGenerator).nextId('duc-carousel')}-viewport`;

    /** @docs-private */
    readonly _effect = computed(() => this.effect() ?? this._config.effect);
    protected readonly _vertical = computed(
        () => (this.orientation() ?? this._config.orientation) === 'vertical'
    );
    protected readonly _navigation = computed(() => this.navigation() ?? this._config.navigation);
    protected readonly _indicators = computed(() => this.indicators() ?? this._config.indicators);
    private readonly _mouseDrag = computed(() => this.mouseDrag() ?? this._config.mouseDrag);
    protected readonly _draggable = computed(() => this._effect() !== 'fade' && this._mouseDrag());
    protected readonly _align = computed<CarouselAlign>(() =>
        this._effect() === 'fade' ? 'start' : this.align()
    );
    private readonly _preload = computed(() => this.preload() ?? this._config.preload);

    /** Width of the carousel, for its breakpoints. */
    private readonly _width = signal(0);
    private readonly _breakpoint = computed(() => atWidth(this._width(), this.breakpoints()));
    private readonly _breakpointPerView = computed(() => {
        const perView = this._breakpoint()?.slidesPerView;
        return perView == null ? undefined : slidesPerViewAttribute(perView);
    });
    /** Slides a move advances, from the breakpoint or the input. */
    private readonly _perMove = computed(
        () => carouselCountAttribute(this._breakpoint()?.slidesPerMove, 1) ?? this.slidesPerMove()
    );

    protected readonly _perView = computed<CarouselSlidesPerView>(() => {
        if (this._effect() === 'fade') return 1;
        return this._breakpointPerView() ?? this.slidesPerView();
    });

    protected readonly _peek = computed(
        () =>
            this._effect() !== 'fade' &&
            this._perView() !== 'auto' &&
            (this._breakpoint()?.peek ?? this.peek() ?? this._config.peek)
    );

    /** Whether a fling stops at the next slide, as with fewer than two in view. */
    protected readonly _oneByOne = computed(() => {
        const perView = this._perView();
        return perView !== 'auto' && perView < 2;
    });

    /** Whether Tab reaches anything in the slides. If not, the viewport is a tab stop itself. */
    protected readonly _holdsTabbable = trackTabbableContent(() => this._viewport().nativeElement);

    private readonly _move = computed(() => {
        if (this._effect() === 'fade') return 1;
        const perView = this._perView();
        return this._perMove() ?? (perView === 'auto' ? 1 : Math.max(1, Math.floor(perView)));
    });

    /** @docs-private */
    readonly _count = computed(() => this._slides().length);

    /** Measured slide positions; `null` before measuring or on the server. */
    private readonly _geometry = signal<Geometry | null>(null);

    /** Number of whole slides a view takes. */
    private readonly _span = computed(() => {
        const perView = this._perView();
        return perView === 'auto' ? 1 : Math.max(1, Math.ceil(perView - 1e-9));
    });

    /** Whether the slides loop without a seam, which needs a page to spare beyond the view. */
    protected readonly _seamless = computed(() => {
        const perView = this._perView();
        if (!this.loop() || this._effect() === 'fade' || perView === 'auto') return false;
        return seamless(this._count(), perView, this._move(), this._align() === 'center');
    });

    /** Whether the ends join, by a loop or a rewind. */
    private readonly _wraps = computed(() => this.loop() || this.rewind());

    /** Last slide a scroll can start at. */
    private readonly _reach = computed(() => {
        const count = this._count();
        if (count === 0) return 0;
        if (this._effect() === 'fade' || this._align() === 'center' || this._seamless()) {
            return count - 1;
        }
        // Positions measured in a loop that has since ended are stale.
        const geometry = this._geometry();
        if (geometry && geometry.targets.length === count && geometry.first === 0) {
            const last = geometry.targets.findIndex(target => target >= geometry.maxScroll - 1);
            return last < 0 ? count - 1 : last;
        }
        const perView = this._perView();
        return reachOf(count, perView === 'auto' ? 1 : perView, false);
    });

    private readonly _starts = computed(() =>
        this._seamless()
            ? loopStarts(this._count(), this._move())
            : pageStarts(this._reach(), this._move())
    );

    /**
     * Index of the slide at rest, or the destination of a move.
     * @docs-private
     */
    readonly _current = signal(0);

    /** Destination of the move in progress. */
    private _target: number | null = null;
    private readonly _targetTimer = new ManagedTimeout();
    private readonly _settleTimer = new ManagedTimeout();
    private _frame = 0;

    /** Slide laid out first in a seamless loop. */
    private _first = 0;
    /** Animation frame of the move in progress. */
    private _animation = 0;
    /** Move in progress: its path and frame times, so the next move continues at its speed. */
    private _glide: { path: Glide; started: number | null; last: number | null } | null = null;
    /** Distance the row is pulled past an end by a drag. */
    private _overscroll = 0;
    /** Tracks drag speed for the release. */
    private readonly _tracker = new VelocityTracker();

    /** Slide announced as at rest; updates once a move settles. */
    private readonly _settled = signal(0);
    /** Slide last emitted through `slideChange`. */
    private _announced = 0;
    /** Cause of the move in progress, for `slideChange`. */
    private _source: CarouselMoveSource | null = null;

    /** Number of slides. */
    readonly count: Signal<number> = this._count;

    /** Index of the current slide's page. */
    readonly page: Signal<number> = computed(() => pageOf(this._current(), this._starts()));

    /** Number of pages. */
    readonly pageCount: Signal<number> = computed(() => this._starts().length);

    /** Whether there is a previous slide, a loop or a rewind. */
    readonly canGoPrevious: Signal<boolean> = computed(() => {
        if (this._count() < 2) return false;
        if (this._wraps()) return this.pageCount() > 1;
        return this._current() > 0;
    });

    /** Whether there is a next slide, a loop or a rewind. */
    readonly canGoNext: Signal<boolean> = computed(() => {
        if (this._count() < 2) return false;
        if (this._wraps()) return this.pageCount() > 1;
        return this._current() < this._reach();
    });

    protected readonly _interval = computed(() => {
        const value = this.autoplay();
        return value === true ? this._config.autoplayInterval : value;
    });
    /** Whether autoplay was stopped by `pause()`, keyboard focus or a user's move. */
    private readonly _stopped = signal(false);
    private readonly _hovered = signal(false);
    private readonly _pageHidden = signal(false);
    /** Whether the carousel is scrolled out of view. */
    private readonly _offscreen = signal(false);
    protected readonly _dragging = signal(false);
    /** Whether a finger is on the slides. */
    private readonly _touching = signal(false);
    /** Time the current slide's turn had run when paused. */
    private _elapsed: { index: number; milliseconds: number } | null = null;

    /** Whether the user resumed autoplay while hovering or focused. */
    private readonly _resumed = signal(false);

    /** Whether there is autoplay to control. */
    protected readonly _hasRotation = computed(() => this._interval() > 0 && this.pageCount() > 1);

    /** Whether hovering holds autoplay. */
    private readonly _held = computed(() => !this._resumed() && this._hovered());

    /** Whether autoplay is on and not stopped. Temporary holds don't change it. */
    readonly playing: Signal<boolean> = computed(() => this._hasRotation() && !this._stopped());

    /** Whether the carousel is rotating now, with nothing holding it. */
    readonly rotating: Signal<boolean> = computed(
        () =>
            this._isBrowser &&
            this.playing() &&
            !this._held() &&
            !this._pageHidden() &&
            !this._offscreen() &&
            !this._dragging() &&
            !this._touching()
    );

    protected readonly _status = computed(() => {
        const count = this._count();
        if (count === 0) return '';
        const first = Math.min(this._settled(), count - 1);
        const perView = this._perView();
        const shown = perView === 'auto' || this._align() === 'center' ? 1 : Math.floor(perView);
        const last = Math.min(count - 1, first + Math.max(1, shown) - 1);
        return this._labels.status(first + 1, last + 1, count);
    });

    private _gesture: Gesture | null = null;
    private _swallowClick = false;
    private _rendered = false;

    constructor() {
        inject(StylesRegistry).register(_A11yStylesLoader);
        // Under reduced motion autoplay starts stopped.
        this._stopped.set(!this._animations.animate());

        const resizes = inject(SharedResizeObserver);
        const stopObserving = resizes.observe(this._host, () => {
            this._width.set(this._host.clientWidth);
            // A move in progress was measured for the old size, so it lands at once.
            if (this._animation) this._interrupt();
            if (!this._gesture) this._setOverscroll(0);
            this._measure();
            this._realign();
            this._fitHeight();
        });

        // Re-measure as slides resize, once per batch of changes.
        effect(onCleanup => {
            const slides = this._slides();
            if (this._perView() !== 'auto' && !this.autoHeight()) return;
            let queued = false;
            let stopped = false;
            const resized = () => {
                if (queued) return;
                queued = true;
                queueMicrotask(() => {
                    queued = false;
                    if (stopped) return;
                    this._measure();
                    this._realign();
                    this._fitHeight();
                });
            };
            const stops = untracked(() =>
                slides.map(slide => resizes.observe(slide._element, resized))
            );
            onCleanup(() => {
                stopped = true;
                stops.forEach(stop => stop());
            });
        });

        // These change where each slide rests.
        effect(() => {
            this._slides();
            this._perView();
            this._peek();
            this._vertical();
            this._effect();
            this.align();
            this.autoHeight();
            this._seamless();
            untracked(() =>
                afterNextRender(
                    () => {
                        this._layOut();
                        this._measure();
                        this._realign();
                        this._recentre();
                        this._fitHeight();
                    },
                    { injector: this._injector }
                )
            );
        });

        // A new index moves there. The first is only recorded; the first render scrolls to it.
        effect(() => {
            const wanted = this.index();
            untracked(() => {
                const index = this._clamp(wanted);
                if (index !== this._current() && !this._rendered && this._isBrowser) {
                    this._current.set(index);
                    if (index !== wanted) this.index.set(index);
                } else if (index !== this._current()) {
                    this._go(index, this._rendered, 'api', 'nearest');
                } else if (index !== wanted) {
                    this.index.set(index);
                }
            });
        });

        // Bring the current slide back in range when slides go or the reach shortens.
        effect(() => {
            this._reach();
            const count = this._count();
            untracked(() => {
                const index = this._clamp(this._current());
                if (index === this._current()) return;
                if (count > 0 && this._isBrowser) {
                    // New slides aren't laid out yet: announce now and scroll once they are.
                    this._interrupt();
                    this._current.set(index);
                    if (this.index() !== index) this.index.set(index);
                    afterNextRender(
                        () => {
                            if (this._current() === index) this._go(index, false, 'api', 'direct');
                        },
                        { injector: this._injector }
                    );
                    return;
                }
                if (count > 0) {
                    this._go(index, false, 'api', 'direct');
                    return;
                }
                // No slides: the index is 0.
                this._current.set(0);
                this._settled.set(0);
                this._announced = 0;
                this.index.set(0);
            });
        });

        // Under `fade`, focus moves to the viewport from a slide that turns inert,
        // whatever turned it, before the browser drops it.
        // After the render, when the viewport can take focus.
        effect(() => {
            this._slides();
            this._current();
            if (this._effect() !== 'fade') return;
            untracked(() =>
                afterNextRender(() => this._rescueFocus(), { injector: this._injector })
            );
        });

        // Autoplay: one turn per slide; pausing keeps the remaining time.
        effect(onCleanup => {
            if (!this.rotating()) return;
            const index = this._current();
            const interval = this._interval();
            const before = this._elapsed?.index === index ? this._elapsed.milliseconds : 0;
            const started = Date.now();
            const timer = setTimeout(
                () => {
                    this._elapsed = null;
                    this._advance();
                },
                Math.max(0, interval - before)
            );
            onCleanup(() => {
                clearTimeout(timer);
                this._elapsed = { index, milliseconds: before + (Date.now() - started) };
            });
        });

        // Emits when autoplay starts or stops playing.
        let playing: boolean | null = null;
        effect(() => {
            const now = this.playing();
            if (playing !== null && now !== playing) this.rotationChange.emit(now);
            playing = now;
        });

        afterNextRender(() => {
            this._width.set(this._host.clientWidth);
            this._layOut();
            this._measure();
            if (this._current() > 0 || this._seamless()) {
                this._scrollTo(this._current(), false, 'direct');
            }
            this._settled.set(this._current());
            this._announced = this._current();
            this._source = null;
            this._fitHeight();
            this._rendered = true;
            this._warnWithoutName();
        });

        const visibility = () => this._pageHidden.set(this._document.visibilityState === 'hidden');
        // A wheel along the axis is the user's move; across it scrolls the page.
        const wheel = (event: WheelEvent) => {
            if (!this._alongAxis(event) || this._inNested(event.target)) return;
            this._onInteract();
            this._source = 'gesture';
            if (this._animation) this._interrupt();
            this._setOverscroll(0);
        };
        const swallow = (event: MouseEvent) => {
            if (!this._swallowClick) return;
            this._swallowClick = false;
            event.preventDefault();
            event.stopPropagation();
        };
        // A finger holds autoplay; a swipe along the axis is the user's move.
        // Touch events, since the browser cancels a finger's pointer once it scrolls.
        let touch: { startX: number; startY: number; decided: boolean } | null = null;
        const touchStart = (event: TouchEvent) => {
            const point = event.touches[0];
            if (!point || event.touches.length > 1 || this._inNested(event.target)) return;
            touch = { startX: point.clientX, startY: point.clientY, decided: false };
            this._touching.set(true);
        };
        const touchMove = (event: TouchEvent) => {
            const point = event.touches[0];
            if (!touch || touch.decided || !point) return;
            const distanceX = Math.abs(point.clientX - touch.startX);
            const distanceY = Math.abs(point.clientY - touch.startY);
            const along = this._vertical() ? distanceY : distanceX;
            const across = this._vertical() ? distanceX : distanceY;
            if (Math.max(along, across) < DRAG_THRESHOLD_PX) return;
            touch.decided = true;
            if (along > across) this._onInteract();
        };
        const touchEnd = (event: TouchEvent) => {
            if (event.touches.length > 0) return;
            touch = null;
            this._touching.set(false);
        };
        const passive = { passive: true };
        let watcher: IntersectionObserver | null = null;
        afterNextRender(() => {
            // Autoplay waits while the carousel is out of view.
            if (typeof IntersectionObserver === 'function') {
                watcher = new IntersectionObserver(entries => {
                    const entry = entries[entries.length - 1];
                    if (entry) this._offscreen.set(!entry.isIntersecting);
                });
                watcher.observe(this._host);
            }
            this._document.addEventListener('visibilitychange', visibility);
            // A drag ends in a click, which is swallowed.
            this._viewport().nativeElement.addEventListener('click', swallow, true);
            const viewport = this._viewport().nativeElement;
            viewport.addEventListener('wheel', wheel, passive);
            viewport.addEventListener('touchstart', touchStart, passive);
            viewport.addEventListener('touchmove', touchMove, passive);
            viewport.addEventListener('touchend', touchEnd, passive);
            viewport.addEventListener('touchcancel', touchEnd, passive);
        });

        inject(DestroyRef).onDestroy(() => {
            stopObserving();
            watcher?.disconnect();
            this._document.removeEventListener('visibilitychange', visibility);
            const viewport = this._viewport().nativeElement;
            viewport.removeEventListener('click', swallow, true);
            viewport.removeEventListener('wheel', wheel);
            viewport.removeEventListener('touchstart', touchStart);
            viewport.removeEventListener('touchmove', touchMove);
            viewport.removeEventListener('touchend', touchEnd);
            viewport.removeEventListener('touchcancel', touchEnd);
            this._clearTimers();
            this._cancelAnimation();
            if (this._frame && typeof cancelAnimationFrame === 'function') {
                cancelAnimationFrame(this._frame);
            }
        });
    }

    /** Moves forward a page, wrapping when looping or rewinding. */
    next(): void {
        this._step(1, 'api');
    }

    /** Moves back a page, wrapping when looping or rewinding. */
    previous(): void {
        this._step(-1, 'api');
    }

    /** Moves to a slide by index. */
    goTo(index: number): void {
        if (!Number.isFinite(index)) return;
        this._go(this._clamp(Math.round(index)), true, 'api', 'nearest');
    }

    /** Starts autoplay, overriding hover and focus holds. A paused turn resumes where it was. */
    play(): void {
        this._stopped.set(false);
        this._resumed.set(true);
    }

    /** Stops autoplay until `play()`. */
    pause(): void {
        this._stopped.set(true);
        this._resumed.set(false);
    }

    /** @docs-private */
    _indexOf(slide: unknown): number {
        return this._slides().indexOf(slide as CarouselSlide);
    }

    /** @docs-private */
    _inView(index: number): boolean {
        const current = this._current();
        if (this._effect() === 'fade' || this._align() === 'center') return index === current;
        return within(index, current, this._span(), this._count(), 0, this._seamless());
    }

    /** @docs-private */
    _near(index: number): boolean {
        const count = this._count();
        const current = this._current();
        const preload = this._preload();
        if (this._effect() === 'fade') {
            return within(index, current, 1, count, preload, this._wraps());
        }
        if (this._align() === 'center') {
            // When centred, neighbours show on both sides.
            const side = Math.ceil((this._span() - 1) / 2) + preload;
            return within(index, current, 1, count, side, this._wraps());
        }
        return within(index, current, this._span(), count, preload, this._wraps());
    }

    /** @docs-private */
    _slideLabel(index: number, label: string): string {
        return this._labels.slideLabel(index + 1, this._count(), label);
    }

    protected _pages(): readonly number[] {
        return this._starts();
    }

    protected _indicatorLabel(page: number): string {
        const pages = this.pageCount();
        return pages === this._count()
            ? this._labels.slideIndicator(page + 1, pages)
            : this._labels.pageIndicator(page + 1, pages);
    }

    /** Returns the ID of a page's first slide, which its tab controls. */
    protected _pageSlideId(start: number): string | null {
        return this._slides()[start]?.id ?? null;
    }

    protected _onPrevious(): void {
        if (this.canGoPrevious()) this._step(-1, 'navigation');
    }

    protected _onNext(): void {
        if (this.canGoNext()) this._step(1, 'navigation');
    }

    protected _onIndicator(page: number): void {
        const start = this._starts()[page];
        if (start != null) this._go(start, true, 'indicator', 'nearest');
    }

    /** Handles arrow keys on the indicators' tab list. */
    protected _onIndicatorKeydown(event: KeyboardEvent): void {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        const pages = this.pageCount();
        const rtl = !this._vertical() && this._isRtl();
        let page = this.page();
        switch (event.key) {
            case 'ArrowRight':
                page += rtl ? -1 : 1;
                break;
            case 'ArrowLeft':
                page += rtl ? 1 : -1;
                break;
            case 'ArrowDown':
                page += 1;
                break;
            case 'ArrowUp':
                page -= 1;
                break;
            case 'Home':
                page = 0;
                break;
            case 'End':
                page = pages - 1;
                break;
            default:
                return;
        }
        event.preventDefault();
        page = (page + pages) % pages;
        this._onIndicator(page);
        afterNextRender(
            () =>
                this._indicatorList()
                    ?.nativeElement.querySelectorAll<HTMLElement>('.duc-carousel__indicator')
                    [page]?.focus(),
            { injector: this._injector }
        );
    }

    /** Handles arrow keys anywhere inside, except in controls with their own. */
    protected _onKeydown(event: KeyboardEvent): void {
        if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
        if (this._ownKeysAndPointer(event.target)) return;
        let direction: 1 | -1 | 0 = 0;
        if (this._vertical()) {
            if (event.key === 'ArrowDown') direction = 1;
            else if (event.key === 'ArrowUp') direction = -1;
        } else {
            const rtl = this._isRtl();
            if (event.key === 'ArrowRight') direction = rtl ? -1 : 1;
            else if (event.key === 'ArrowLeft') direction = rtl ? 1 : -1;
        }
        if (!direction) return;
        event.preventDefault();
        if (direction > 0 ? this.canGoNext() : this.canGoPrevious()) {
            this._step(direction, 'keyboard');
        }
    }

    protected _onScroll(): void {
        if (
            this._effect() === 'fade' ||
            this._frame ||
            typeof requestAnimationFrame !== 'function'
        ) {
            return;
        }
        this._frame = requestAnimationFrame(() => {
            this._frame = 0;
            // A resize can scroll the row; that isn't a move.
            if (this._laidOutAgain()) return;
            // Glides and drags paint as they move; fingers, wheels and snaps paint here.
            if (!this._animation && !this._gesture?.moved) this._paint(this._position());
            this._readScroll(false);
        });
        // Fallback for browsers without `scrollend`.
        if (!('onscrollend' in (this._document.defaultView ?? {}))) {
            this._settleTimer.cancel();
            this._settleTimer.schedule(() => this._settle(false), 150);
        }
    }

    protected _onScrollEnd(): void {
        this._settle(false);
    }

    protected _onHover(event: PointerEvent, over: boolean): void {
        // A finger leaves no hover to end; it holds autoplay by `touchstart`.
        if (event.pointerType === 'touch') return;
        this._hovered.set(over);
        if (!over) this._resumed.set(false);
    }

    protected _onFocusIn(event: FocusEvent): void {
        const target = event.target as HTMLElement | null;
        if (!target) return;
        // Keyboard focus inside stops autoplay, per the WAI-ARIA carousel pattern.
        if (this._hasRotation() && target.matches(':focus-visible')) this._stopped.set(true);
    }

    protected _onFocusOut(event: FocusEvent): void {
        const next = event.relatedTarget as Node | null;
        if (next && this._host.contains(next)) return;
        if (!this._hovered()) this._resumed.set(false);
    }

    protected _onPointerDown(event: PointerEvent): void {
        if (!event.isPrimary || event.button !== 0 || this._gesture) return;
        // Nested carousels handle their own pointers.
        if (this._inNested(event.target)) return;
        // Pointers in fields select text rather than drag.
        if (this._ownKeysAndPointer(event.target)) return;
        const fade = this._effect() === 'fade';
        const mouse = event.pointerType === 'mouse';
        // A touch alone doesn't stop autoplay; a swipe along the axis does.
        if (!fade) {
            // Catch the row where it is, laying out room either side in a loop.
            if (this._animation) this._interrupt();
            this._recentre();
            this._source = 'gesture';
        }
        // Fingers scroll a sliding carousel natively; the mouse drags if allowed.
        const tracked = fade ? !mouse || this._mouseDrag() : mouse && this._mouseDrag();
        if (!tracked) return;
        this._gesture = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            position: fade ? 0 : this._position(),
            scale: fade ? 1 : drawnScale(this._viewport().nativeElement, this._vertical()),
            startIndex: this._current(),
            moved: false
        };
        this._tracker.reset();
    }

    protected _onPointerMove(event: PointerEvent): void {
        const gesture = this._gesture;
        if (!gesture || event.pointerId !== gesture.pointerId) return;
        const along = this._vertical()
            ? event.clientY - gesture.startY
            : event.clientX - gesture.startX;
        if (!gesture.moved && Math.abs(along) < DRAG_THRESHOLD_PX) return;
        const slide = this._effect() !== 'fade';
        if (!gesture.moved) {
            gesture.moved = true;
            this._dragging.set(slide);
            if (slide) {
                this._onInteract();
                this._holdSnap(true);
            }
            try {
                this._viewport().nativeElement.setPointerCapture?.(event.pointerId);
            } catch {
                // Pointer no longer active, so the gesture runs uncaptured.
            }
        }
        if (slide) {
            event.preventDefault();
            // The row follows the pointer, with rubber banding past the ends.
            const wanted = gesture.position + this._forward(along) / gesture.scale;
            const max = this._geometry()?.maxScroll ?? 0;
            const inside = this._seamless() ? wanted : clamp(wanted, 0, max);
            const size = this._geometry()?.viewportSize ?? 0;
            const position = inside + rubberBand(wanted - inside, size);
            this._tracker.add(performance.now(), position);
            this._setPosition(position);
        }
    }

    protected _onPointerUp(event: PointerEvent): void {
        const gesture = this._gesture;
        if (!gesture || event.pointerId !== gesture.pointerId) return;
        this._gesture = null;
        if (!gesture.moved) return;
        this._swallowClick = true;
        setTimeout(() => (this._swallowClick = false));
        const along = this._vertical()
            ? event.clientY - gesture.startY
            : event.clientX - gesture.startX;
        // Content follows the pointer, so forward is against it.
        const forward = (this._vertical() || !this._isRtl() ? -along : along) > 0;
        if (this._effect() === 'fade') {
            const across = this._vertical()
                ? event.clientX - gesture.startX
                : event.clientY - gesture.startY;
            if (Math.abs(along) > FLING_PX && Math.abs(along) > Math.abs(across)) {
                if (forward ? this.canGoNext() : this.canGoPrevious()) {
                    this._step(forward ? 1 : -1, 'gesture');
                }
            }
            return;
        }
        this._dragging.set(false);
        // Land on the slide nearest the throw, advancing at least one when flung or pulled 40px.
        const velocity = this._tracker.velocity(performance.now());
        this._tracker.reset();
        const geometry = this._measure();
        const position = this._position();
        let index = gesture.startIndex;
        if (geometry) {
            const thrown = this._oneByOne() ? position : position + velocity * THROW_MS;
            index = this._indexAt(clamp(thrown, 0, geometry.maxScroll), geometry);
        }
        const flung = Math.abs(velocity) > FLING_VELOCITY;
        const onward = flung ? velocity > 0 : forward;
        if (index === gesture.startIndex && (flung || Math.abs(along) > FLING_PX)) {
            const count = this._count();
            index = this._seamless()
                ? (gesture.startIndex + (onward ? 1 : -1) + count) % count
                : step(gesture.startIndex, onward ? 1 : -1, this._everySlide(), false);
        }
        this._go(this._clamp(index), true, 'gesture', 'direct', velocity);
    }

    /** Ends a gesture when the viewport loses capture, except for a finger's initial capture. */
    protected _onLostCapture(event: PointerEvent): void {
        if (event.target === this._viewport().nativeElement) this._onPointerUp(event);
    }

    protected _onDragStart(event: DragEvent): void {
        // Stops images and links starting their own drag.
        if (this._mouseDrag()) event.preventDefault();
    }

    /** Whether a wheel event scrolls along the slides. Shift turns a mouse wheel sideways. */
    private _alongAxis(event: WheelEvent): boolean {
        if (this._effect() === 'fade') return false;
        const horizontal = Math.abs(event.deltaX);
        const vertical = Math.abs(event.deltaY);
        if (this._vertical()) return !event.shiftKey && vertical > horizontal;
        return event.shiftKey ? horizontal + vertical > 0 : horizontal > vertical;
    }

    /** Whether an event comes from a control inside that has its own arrow keys and pointer. */
    private _ownKeysAndPointer(target: EventTarget | null): boolean {
        if (!isElement(target)) return false;
        const control = target.closest(OWN_KEYS_AND_POINTER);
        return control != null && control !== this._host && this._host.contains(control);
    }

    /** Whether an event comes from a carousel nested in a slide. */
    private _inNested(target: EventTarget | null): boolean {
        if (!isElement(target)) return false;
        const viewport = target.closest('.duc-carousel__viewport');
        return viewport != null && viewport !== this._viewport().nativeElement;
    }

    /** Handles a user's move, which stops autoplay if configured to. */
    private _onInteract(): void {
        if (this._config.stopOnInteraction && this._hasRotation()) this._stopped.set(true);
    }

    /** Moves a page forward or back. */
    private _step(direction: 1 | -1, source: CarouselMoveSource): void {
        const starts = this._starts();
        const byView = this._viewStep(direction);
        const target = byView ?? step(this._current(), direction, starts, this._wraps());
        if (target === this._current()) return;
        // A seamless loop continues the same way; a rewind runs straight back.
        const travel: Travel = this._seamless() ? direction : 'direct';
        this._go(target, true, source, travel);
    }

    /** Next slide for content-sized slides, a view at a time. `null` if not applicable. */
    private _viewStep(direction: 1 | -1): number | null {
        if (this._perView() !== 'auto' || this._perMove()) return null;
        const geometry = this._geometry();
        const current = this._current();
        const base = geometry?.targets[current];
        if (!geometry || base == null) return null;
        const reach = this._reach();
        const { targets, viewportSize } = geometry;
        if (direction > 0) {
            if (current >= reach) return this._wraps() ? 0 : current;
            let next = current + 1;
            for (let index = current + 1; index <= reach; index++) {
                if ((targets[index] ?? Infinity) < base + viewportSize - 1) next = index;
            }
            return Math.min(Math.max(next, current + 1), reach);
        }
        if (current <= 0) return this._wraps() ? reach : current;
        let back = current - 1;
        for (let index = current - 1; index >= 0; index--) {
            if ((targets[index] ?? -Infinity) >= base - viewportSize + 1) back = index;
        }
        return clamp(back, 0, current - 1);
    }

    /** Autoplay's move: forward, wrapping to the first. */
    private _advance(): void {
        const target = step(this._current(), 1, this._starts(), true);
        this._go(target, true, 'autoplay', this._seamless() ? 1 : 'direct');
    }

    /** Moves to a slide, announcing it at once. */
    private _go(
        index: number,
        animate: boolean,
        source: CarouselMoveSource,
        travel: Travel,
        velocity?: number
    ): void {
        if (source !== 'autoplay' && source !== 'api') this._onInteract();
        this._source = source;
        const previous = this._current();
        // Moving to the current slide keeps its turn.
        if (index !== previous) this._elapsed = null;
        this._current.set(index);
        if (this.index() !== index) this.index.set(index);
        if (this._effect() === 'fade' || !this._isBrowser) {
            this._fitHeight();
            this._settleAt(index);
            return;
        }
        this._scrollTo(index, animate, travel, velocity);
    }

    /** Moves focus to the viewport when it is in a slide that has faded out. */
    private _rescueFocus(): void {
        const active = this._document.activeElement;
        const slide = this._slides().find(each => each._element.contains(active));
        if (slide?._fade() === 'out') {
            this._viewport().nativeElement.focus({ preventScroll: true });
        }
    }

    /** Glides to a slide, continuing at the current speed. Seamless loops are reordered first. */
    private _scrollTo(index: number, animate: boolean, travel: Travel, velocity?: number): void {
        const previous = this._animation ? this._glide : null;
        const speed = velocity ?? this._glideVelocity();
        // A takeover counts from the old glide's last frame, where the row is.
        const resume = velocity == null ? (previous?.last ?? null) : null;
        this._cancelAnimation();
        if (this._seamless() && travel !== 'direct') this._makeRoom(index, travel);
        const geometry = this._measure();
        const to = geometry?.targets[index];
        if (!geometry || to == null) {
            this._setOverscroll(0);
            this._holdSnap(false);
            this._settleAt(index);
            return;
        }
        this._target = index;
        this._fitHeight();
        const from = this._position();
        const smooth = animate && this._animations.animate();
        const duration = smooth ? this._duration(to - from, geometry.viewportSize, speed) : 0;
        this._targetTimer.cancel();
        // Ends the move even if no frame comes, as in a hidden tab.
        this._targetTimer.schedule(() => this._land(to), duration + 300);
        if (
            duration <= 0 ||
            Math.abs(to - from) < 0.5 ||
            typeof requestAnimationFrame !== 'function'
        ) {
            this._land(to);
            return;
        }
        this._holdSnap(true);
        const path = glide(
            from,
            to,
            duration,
            easingCurve(resolveEasing(this._host, CAROUSEL_MOTION_TOKENS.slideEasing, '')),
            speed
        );
        const state = { path, started: resume, last: null as number | null };
        this._glide = state;
        // Uses frame timestamps for steady steps. From rest it counts from one frame earlier.
        const frame = (time: number) => {
            state.started ??= time - FRAME_MS;
            state.last = time;
            const elapsed = time - state.started;
            if (elapsed < duration) {
                this._setPosition(path.at(elapsed));
                this._animation = requestAnimationFrame(frame);
            } else {
                this._animation = 0;
                this._land(to);
            }
        };
        this._animation = requestAnimationFrame(frame);
    }

    /** Returns the speed of the move in progress at its last frame, in pixels per millisecond. */
    private _glideVelocity(): number {
        const glide = this._glide;
        if (!glide || !this._animation) return 0;
        const elapsed =
            glide.started == null || glide.last == null ? 0 : glide.last - glide.started;
        return glide.path.velocityAt(elapsed);
    }

    /** Lands a move exactly on its slide and turns snapping back on. */
    private _land(to: number): void {
        this._cancelAnimation();
        this._holdSnap(true);
        this._setPosition(to);
        this._holdSnap(false);
        this._settle(true);
        this._recentre();
    }

    /** Handles the end of a scroll. A move only ends where it was going, unless forced. */
    private _settle(force: boolean): void {
        if (this._effect() === 'fade' || this._gesture?.moved) return;
        if (this._animation && !force) return;
        if (!force && this._laidOutAgain()) return;
        if (this._target != null && !force) {
            const geometry = this._measure();
            const target = geometry?.targets[this._target];
            if (target != null && Math.abs(target - this._progress()) > 2) return;
        }
        const own = this._target == null && !force;
        this._clearTarget();
        this._readScroll(true);
        // A user's scroll can rest a few pixels off a slide, such as under `depth`; glide the rest.
        if (own && this._offRest()) {
            this._scrollTo(this._current(), true, 'direct');
            return;
        }
        // After a user's scroll, a loop reorders the slides to leave room either way.
        this._recentre();
    }

    /** Stops a move where it is when the user takes over. */
    private _interrupt(): void {
        this._cancelAnimation();
        this._clearTarget();
        this._holdSnap(false);
    }

    private _cancelAnimation(): void {
        if (this._animation && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(this._animation);
        }
        this._animation = 0;
        this._glide = null;
    }

    /** Returns a move's duration from the `slide-duration` token. */
    private _duration(distance: number, view: number, velocity: number): number {
        return moveDuration(
            Math.max(
                0,
                resolveTime(this._host, CAROUSEL_MOTION_TOKENS.slideDuration, MOVE_FALLBACK_MS)
            ),
            distance,
            view,
            velocity
        );
    }

    /** Turns snapping off while the script moves the scroll. */
    private _holdSnap(hold: boolean): void {
        this._viewport().nativeElement.style.scrollSnapType = hold ? 'none' : '';
    }

    /** Fits the viewport's height to the slides a move is going to, under `autoHeight`. */
    private _fitHeight(): void {
        if (!this._isBrowser) return;
        const viewport = this._viewport().nativeElement;
        if (!this.autoHeight() || this._vertical()) {
            viewport.style.removeProperty('--_viewport-block-size');
            return;
        }
        const index = this._target ?? this._current();
        const count = this._count();
        const fade = this._effect() === 'fade';
        const centred = this._align() === 'center';
        let tallest = 0;
        this._slides().forEach((slide, slideIndex) => {
            const shown =
                fade || centred
                    ? slideIndex === index
                    : within(slideIndex, index, this._span(), count, 0, this._seamless());
            if (shown) tallest = Math.max(tallest, slide._element.offsetHeight);
        });
        if (tallest > 0) viewport.style.setProperty('--_viewport-block-size', `${tallest}px`);
    }

    /** Reorders the slides from `_first` with CSS `order`, keeping their elements and focus. */
    private _layOut(): void {
        const slides = this._slides();
        const count = slides.length;
        if (!this._seamless() || this._first >= count) this._first = 0;
        const loop = this._seamless();
        slides.forEach((slide, index) => {
            const order = loop ? String(placeOf(index, this._first, count)) : '';
            if (slide._element.style.order !== order) slide._element.style.order = order;
        });
    }

    /** Reorders a loop so the way to `index` in `travel` direction is unbroken. */
    private _makeRoom(index: number, travel: 1 | -1 | 'nearest'): void {
        const geometry = this._measure();
        if (!geometry) return;
        const count = this._count();
        const here = nearest(geometry.targets, this._progress());
        const way = travel === 'nearest' ? shorter(here, index, count) : travel;
        const steps = distance(here, index, count, way);
        if (steps === 0) return;
        const centred = this._align() === 'center';
        const perView = this._perView();
        const side = centred && perView !== 'auto' ? Math.ceil((perView - 1) / 2) : 0;
        const lowest = side;
        const highest = centred ? count - 1 - side : count - this._span();
        const place = placeOf(here, this._first, count);
        const after = place + way * steps;
        if (after >= lowest && after <= highest) return;
        const from = way > 0 ? lowest : highest;
        if (from + way * steps < lowest || from + way * steps > highest) return;
        this._rotate(rotationFor(here, from, count), here);
    }

    /** Reorders a seamless loop at rest so the current slide sits in the middle. */
    private _recentre(): void {
        if (!this._seamless() || this._target != null || this._animation) return;
        const count = this._count();
        const centred = this._align() === 'center';
        const middle = centred
            ? Math.floor((count - 1) / 2)
            : Math.floor((count - this._span()) / 2);
        const here = this._current();
        const first = rotationFor(here, middle, count);
        if (first === this._first) return;
        this._holdSnap(true);
        this._rotate(first, here);
        this._holdSnap(false);
    }

    /** Reorders the slides from `first`, compensating the scroll so the view stays put. */
    private _rotate(first: number, anchor: number): void {
        const element = this._slides()[anchor]?._element;
        if (!element || first === this._first) return;
        const before = this._positionOf(element);
        this._first = first;
        this._layOut();
        const after = this._positionOf(element);
        this._setProgress(this._progress() + (after - before));
        this._measure();
    }

    /** Whether the scroll rests more than a pixel off the current slide. */
    private _offRest(): boolean {
        // A finger held still isn't at rest.
        if (this._gesture || this._animation || this._touching()) return false;
        const target = this._geometry()?.targets[this._current()];
        return target != null && Math.abs(target - this._position()) >= 1;
    }

    /** Whether a layout change scrolled the row since the last measure, then restores the slide. */
    private _laidOutAgain(): boolean {
        const before = this._geometry();
        if (!before || this._touching() || this._gesture) return false;
        // Compares viewport size, scroll length and direction to avoid measuring every slide.
        const viewport = this._viewport().nativeElement;
        const vertical = this._vertical();
        const client = vertical ? viewport.clientHeight : viewport.clientWidth;
        const length = vertical ? viewport.scrollHeight : viewport.scrollWidth;
        if (
            client === before.viewportSize &&
            Math.max(0, length - client) === before.maxScroll &&
            this._isRtl() === before.rtl
        ) {
            return false;
        }
        this._measure();
        this._realign();
        return true;
    }

    /** Puts the current slide back at rest after a resize. */
    private _realign(): void {
        if (this._effect() === 'fade' || this._gesture || this._target != null || this._animation) {
            return;
        }
        const geometry = this._geometry();
        const target = geometry?.targets[this._current()];
        if (target == null || Math.abs(target - this._position()) < 1) return;
        this._holdSnap(true);
        this._setPosition(target);
        this._holdSnap(false);
    }

    /** Returns the slide at rest for the scroll position, against the last measure. */
    private _readScroll(settled: boolean): void {
        if (this._target != null && !settled) return;
        const geometry = settled ? this._measure() : (this._geometry() ?? this._measure());
        if (!geometry) return;
        const index = this._indexAt(this._progress(), geometry);
        if (index !== this._current()) {
            this._current.set(index);
            if (this.index() !== index) this.index.set(index);
        }
        if (settled) {
            this._fitHeight();
            this._settleAt(index);
        }
    }

    /** Announces the slide at rest and emits `slideChange` when it changed. */
    private _settleAt(index: number): void {
        this._settled.set(index);
        const previousIndex = this._announced;
        const source = this._source ?? 'gesture';
        this._source = null;
        this._announced = index;
        if (!this._rendered || previousIndex === index) return;
        this.slideChange.emit({
            index,
            previousIndex,
            page: pageOf(index, this._starts()),
            source
        });
    }

    private _indexAt(progress: number, geometry: Geometry): number {
        if (!this._seamless() && progress >= geometry.maxScroll - 1 && this._align() === 'start') {
            return this._reach();
        }
        return nearest(geometry.targets, progress);
    }

    /** Measures where each slide rests. `null` when nothing is laid out, as in a hidden tab. */
    private _measure(): Geometry | null {
        if (!this._isBrowser || this._effect() === 'fade') return null;
        const viewport = this._viewport().nativeElement;
        const vertical = this._vertical();
        const client = vertical ? viewport.clientHeight : viewport.clientWidth;
        const slides = this._slides();
        if (client === 0) return null;
        if (slides.length === 0) return this._geometry();
        const style = getComputedStyle(viewport);
        const padding = parseFloat(vertical ? style.paddingTop : style.paddingInlineStart) || 0;
        const max = Math.max(0, (vertical ? viewport.scrollHeight : viewport.scrollWidth) - client);
        const centre = this._align() === 'center';
        const starts: number[] = [];
        const sizes: number[] = [];
        const targets = slides.map(slide => {
            const rect = slide._element.getBoundingClientRect();
            const position = this._positionOf(slide._element, rect);
            const size = this._sizeOf(slide._element, rect);
            starts.push(position);
            sizes.push(size);
            const target = centre ? position + size / 2 + padding - client / 2 : position;
            return clamp(target, 0, max);
        });
        const geometry = {
            targets,
            starts,
            sizes,
            maxScroll: max,
            viewportSize: client,
            first: this._first,
            rtl: this._isRtl()
        };
        const previous = this._geometry();
        if (
            !previous ||
            previous.maxScroll !== max ||
            previous.viewportSize !== client ||
            previous.first !== this._first ||
            previous.rtl !== geometry.rtl ||
            previous.targets.length !== targets.length ||
            previous.targets.some(
                (target, index) => Math.abs(target - (targets[index] ?? 0)) > 0.5
            ) ||
            previous.starts.some((start, index) => Math.abs(start - (starts[index] ?? 0)) > 0.5)
        ) {
            this._geometry.set(geometry);
            this._paint(this._position());
        }
        return geometry;
    }

    /** Returns a slide's start along the scroll, ignoring effect scaling and overscroll. */
    private _positionOf(element: HTMLElement, rect = element.getBoundingClientRect()): number {
        const viewport = this._viewport().nativeElement;
        const frame = viewport.getBoundingClientRect();
        const style = getComputedStyle(viewport);
        const progress = this._progress() + this._overscroll;
        const half = this._sizeOf(element, rect) / 2;
        const vertical = this._vertical();
        const scale = drawnScale(viewport, vertical, frame);
        if (vertical) {
            const padding = parseFloat(style.paddingTop) || 0;
            const centre = ((rect.top + rect.bottom) / 2 - frame.top) / scale;
            return centre - half - viewport.clientTop + progress - padding;
        }
        const padding = parseFloat(style.paddingInlineStart) || 0;
        const centre = this._isRtl()
            ? (frame.right - (rect.left + rect.right) / 2) / scale
            : ((rect.left + rect.right) / 2 - frame.left) / scale;
        return centre - half - viewport.clientLeft + progress - padding;
    }

    /** Returns a slide's laid-out size along the axis. */
    private _sizeOf(element: HTMLElement, rect: DOMRect): number {
        const vertical = this._vertical();
        const laid = vertical ? element.offsetHeight : element.offsetWidth;
        return laid || (vertical ? rect.height : rect.width);
    }

    /** Moves the row to a scroll position. Past an end, the rest is drawn as overscroll. */
    private _setPosition(position: number): void {
        const max = this._geometry()?.maxScroll;
        const inside = max == null || this._seamless() ? position : clamp(position, 0, max);
        this._setProgress(inside);
        this._setOverscroll(position - inside);
        // Overscroll moves the row whole; effects stay as at the end.
        this._paint(inside);
    }

    /** Returns the row's position, including overscroll. */
    private _position(): number {
        return this._progress() + this._overscroll;
    }

    /** Draws the slides moved past an end by `overscroll`, clipped by the viewport. */
    private _setOverscroll(overscroll: number): void {
        const value = Math.abs(overscroll) < 0.05 ? 0 : overscroll;
        if (value === this._overscroll) return;
        this._overscroll = value;
        // Forward along the scroll draws the slides back.
        const shift = `${(this._vertical() || !this._isRtl() ? -value : value).toFixed(2)}px`;
        const translate = value === 0 ? '' : this._vertical() ? `0 ${shift}` : `${shift} 0`;
        this._slides().forEach(slide => (slide._element.style.translate = translate));
    }

    /** Returns a pointer's travel as a distance forward along the scroll. */
    private _forward(along: number): number {
        return this._vertical() || !this._isRtl() ? -along : along;
    }

    /** Writes `--_distance` and `--_drift` on each slide for the `parallax` and `depth` effects. */
    private _paint(position: number): void {
        const effect = this._effect();
        const geometry = this._geometry();
        if ((effect !== 'parallax' && effect !== 'depth') || !geometry) return;
        const back = this._vertical() || !this._isRtl() ? -1 : 1;
        this._slides().forEach((slide, index) => {
            const size = geometry.sizes[index] ?? 0;
            const start = (geometry.starts[index] ?? 0) - position;
            const end = start + size;
            let outside = 0;
            if (start < 0 && end <= geometry.viewportSize) outside = start;
            else if (end > geometry.viewportSize && start >= 0)
                outside = end - geometry.viewportSize;
            outside = clamp(outside, -1.5 * size, 1.5 * size);
            const style = slide._element.style;
            const distance = size > 0 ? Math.min(1, Math.abs(outside) / size).toFixed(3) : '0';
            const drift = `${(back * outside).toFixed(1)}px`;
            if (style.getPropertyValue('--_distance') !== distance) {
                style.setProperty('--_distance', distance);
            }
            if (style.getPropertyValue('--_drift') !== drift) style.setProperty('--_drift', drift);
        });
    }

    private _setProgress(progress: number): void {
        const viewport = this._viewport().nativeElement;
        if (this._vertical()) viewport.scrollTop = progress;
        else viewport.scrollLeft = this._isRtl() ? -progress : progress;
    }

    /** Returns the scroll position from the start, in any direction. */
    private _progress(): number {
        const viewport = this._viewport().nativeElement;
        if (this._vertical()) return viewport.scrollTop;
        return this._isRtl() ? -viewport.scrollLeft : viewport.scrollLeft;
    }

    private _everySlide(): number[] {
        return Array.from({ length: this._reach() + 1 }, (_, index) => index);
    }

    private _clamp(index: number): number {
        const count = this._count();
        if (count === 0 || !Number.isFinite(index)) return 0;
        return clamp(Math.round(index), 0, this._reach());
    }

    private _isRtl(): boolean {
        return this._isBrowser && getDirection(this._host) === 'rtl';
    }

    private _clearTarget(): void {
        this._target = null;
        this._targetTimer.cancel();
    }

    private _clearTimers(): void {
        this._clearTarget();
        this._settleTimer.cancel();
    }

    private _warnWithoutName(): void {
        if (!isDevMode()) return;
        if (this._host.hasAttribute('aria-label') || this._host.hasAttribute('aria-labelledby')) {
            return;
        }
        devWarning(unnamedCarouselWarning());
    }
}
