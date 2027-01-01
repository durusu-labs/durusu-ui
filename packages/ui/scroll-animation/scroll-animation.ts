import {
    afterNextRender,
    computed,
    DestroyRef,
    Directive,
    DOCUMENT,
    effect,
    ElementRef,
    inject,
    input,
    output,
    PLATFORM_ID,
    signal,
    untracked
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import {
    cancelFrame,
    clamp,
    requestFrame,
    StylesRegistry,
    durationAttribute,
    optionalBooleanAttribute
} from '@durusu/base/utils';
import { MotionService, parseCssTime } from '@durusu/base/motion';
import { Size, classMap, sizeAttribute } from '@durusu/ui/common';
import { injectScrollAnimationConfig } from './scroll-animation-config';
import { DURUSU_SCROLL_ANIMATION_GROUP } from './scroll-animation-group-token';
import { _effectAttribute, _offsetAttribute, _scrubAttribute } from './scroll-animation-transforms';
import { _ScrollAnimationStylesLoader } from './scroll-animation-styles-loader';
import {
    BooleanInput,
    ScrollAnimationContainer,
    ScrollAnimationEffect,
    ScrollAnimationEffectAttribute,
    ScrollAnimationScrub
} from './scroll-animation-types';
import {
    _axisOf,
    _coverProgress,
    _isPast,
    _isRtl,
    _isShowing,
    _layoutBox,
    _readThenWrite,
    _revealMargin,
    _ScrollAxis,
    _scrollerOf,
    _ScrollWatcher,
    _supportsViewTimeline,
    _timelineFollows,
    _visibleBox
} from './scroll-watcher';

/** How a scrubbed animation runs: on a CSS `view()` timeline, or from script. */
type ScrubMode = 'timeline' | 'script';

/** Share of its pass an element takes to arrive when scrubbed. Matches the `animation-range`. */
const SCRUB_RANGE = 0.35;

/** Class that holds an element in its waiting pose. */
const HIDDEN = 'duc-scroll-animation--hidden';

/** Class that keeps the element's own transitions out of a move. */
const MOVING = 'duc-scroll-animation--moving';

/** Properties an arrival animates, read from the waiting pose. */
const POSE = ['opacity', 'translate', 'scale', 'rotate', 'filter', 'clip-path'] as const;

/** Resting value of each pose property, where the element has none of its own. */
const AT_REST: Readonly<Record<(typeof POSE)[number], readonly string[]>> = {
    opacity: ['1'],
    translate: ['none', '0px', '0px 0px'],
    scale: ['none', '1'],
    rotate: ['none', '0deg'],
    filter: ['none'],
    'clip-path': ['none']
};

/** Pose properties every arrival animates; the others only when the pose sets them. */
const ALWAYS = new Set<string>(['opacity', 'translate', 'scale']);

/** Directive that reveals an element as it scrolls into view, fading and moving into place. */
@Directive({
    selector: '[durusuScrollAnimation]',
    exportAs: 'durusuScrollAnimation',
    host: {
        '[class]': '_hostClasses()',
        '(focusin)': '_onFocus()'
    }
})
export class ScrollAnimation {
    private readonly _config = injectScrollAnimationConfig();
    private readonly _group = inject(DURUSU_SCROLL_ANIMATION_GROUP, { optional: true });
    private readonly _document = inject(DOCUMENT);
    private readonly _watcher = inject(_ScrollWatcher);
    private readonly _motion = inject(MotionService);
    private readonly _browser = isPlatformBrowser(inject(PLATFORM_ID));

    /**
     * Animated element.
     * @docs-private
     */
    readonly _host: HTMLElement = inject(ElementRef).nativeElement;

    /** Effect the element arrives with. Defaults to the attribute's, group's or config's. */
    readonly effect = input<ScrollAnimationEffect | undefined, ScrollAnimationEffectAttribute>(
        undefined,
        { transform: _effectAttribute }
    );

    /** Effect from the `durusuScrollAnimation` attribute. Empty is unset. */
    readonly effectAttribute = input<
        ScrollAnimationEffect | undefined,
        ScrollAnimationEffectAttribute
    >(undefined, { alias: 'durusuScrollAnimation', transform: _effectAttribute });

    /** Distance the element travels, or grows by. Defaults to the group's or config's. */
    readonly distance = input<Size | undefined, Size | null | undefined>(undefined, {
        transform: sizeAttribute
    });

    /** Delay before the element arrives, in ms or as text. A group adds its stagger. */
    readonly delay = input<number | undefined, number | string | null | undefined>(undefined, {
        transform: durationAttribute
    });

    /** Distance inside the scroller's far edge that reveals it. Defaults to the config's. */
    readonly offset = input<string | undefined, number | string | null | undefined>(undefined, {
        transform: _offsetAttribute
    });

    /** Whether the element is revealed only once, else it reverses on leaving. */
    readonly once = input<boolean | undefined, BooleanInput>(undefined, {
        transform: optionalBooleanAttribute
    });

    /** Whether the arrival follows the scroll. A time in ms or as text lets it lag behind. */
    readonly scrub = input<
        ScrollAnimationScrub | undefined,
        ScrollAnimationScrub | string | null | undefined
    >(undefined, { transform: _scrubAttribute });

    /** Scroller of the element: an element, a `durusu-scroll-area`, or `null` for the page. */
    readonly container = input<ScrollAnimationContainer>(null);

    /** Emits `true` when the element is revealed, and `false` when it leaves again. */
    readonly revealedChange = output<boolean>();

    /** Whether the element is waiting to be revealed. */
    private readonly _hidden = signal(false);

    /** Bumped by `reset()`, so the element is watched again. */
    private readonly _watchCount = signal(0);

    /** How a scrubbed arrival runs. */
    private readonly _scrubMode = signal<ScrubMode | null>(null);

    /** Axis the scroller scrolls along. */
    private readonly _axis = signal<_ScrollAxis>('block');

    /** Whether a scrubbed element is within a screen of view, so its timeline runs. */
    private readonly _scrubNear = signal(true);

    /** Arrival or departure playing. */
    private _playing: Animation | null = null;

    /** Pose properties the waiting pose sets beyond the usual three. */
    private readonly _posed = new Set<string>(ALWAYS);

    /** Whether the element is revealed: shown, or arriving. */
    readonly revealed = computed(() => !this._hidden());

    /** Resolved effect. */
    protected readonly _effect = computed(
        () =>
            this.effect() ?? this.effectAttribute() ?? this._group?.effect() ?? this._config.effect
    );

    /** Resolved distance. */
    protected readonly _distance = computed(
        () => this.distance() ?? this._group?.distance() ?? this._config.distance
    );

    /** Whether the element is revealed only once. */
    private readonly _once = computed(
        () => this.once() ?? this._group?.once() ?? this._config.once
    );

    /** Resolved offset. */
    private readonly _offset = computed(
        () => this.offset() ?? _offsetAttribute(this._config.offset) ?? '10%'
    );

    /** Whether motion is off, so nothing hides. */
    private readonly _motionOff = computed(() => this._motion.state() === 'disabled');

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-scroll-animation',
            modifiers: [
                this._effect(),
                this._distance(),
                ['scrub', this._scrubMode() === 'timeline' && this._scrubNear()],
                ['scrub-script', this._scrubMode() === 'script'],
                ['inline', this._scrubMode() !== null && this._axis() === 'inline']
            ]
        })
    );

    constructor() {
        inject(StylesRegistry).register(_ScrollAnimationStylesLoader);
        if (!this._browser || !this._watcher.supported) return;

        // Hidden from the first render, so it never shows before arriving.
        this._hide(true);

        // Measured once laid out, so the first check sees where it is.
        const rendered = signal(false);
        afterNextRender({ read: () => rendered.set(true) });
        effect(onCleanup => {
            if (!rendered()) return;
            this._watchCount();
            const scroller = _scrollerOf(this.container());
            const axis = _axisOf(scroller);
            untracked(() => this._axis.set(axis));
            if (this._motionOff()) {
                untracked(() => this._show(true));
                return;
            }
            const scrub = this.scrub();
            if (scrub !== undefined && scrub !== false) {
                onCleanup(untracked(() => this._startScrub(scroller, axis, scrub)));
            } else {
                const offset = this._offset();
                const once = this._once();
                onCleanup(untracked(() => this._watch(scroller, axis, offset, once)));
            }
        });
        inject(DestroyRef).onDestroy(() => {
            this._group?._forget(this);
            this._stopPlaying();
        });
    }

    /** Reveals the element now, with no delay. */
    reveal(): void {
        if (!this._hidden()) return;
        this._show(false);
    }

    /** Hides the element, to be revealed again when it scrolls into view. */
    reset(): void {
        if (this._hidden() || this._scrubMode() || this._motionOff()) return;
        this._hide(true);
        this.revealedChange.emit(false);
        this._watchCount.update(count => count + 1);
    }

    /**
     * Reveals the element after a delay a group worked out.
     * @docs-private
     */
    _arrive(delay: number): void {
        if (!this._hidden()) return;
        this._show(false, delay);
    }

    /**
     * Own delay of the element, in milliseconds.
     * @docs-private
     */
    _ownDelay(): number {
        return this.delay() ?? 0;
    }

    protected _onFocus(): void {
        // Keyboard focus must never land on something hidden.
        if (this._hidden() || this._playing) this._show(true);
    }

    /** Shows the element, at once or arriving. */
    private _show(instant: boolean, delay = 0): void {
        const wasHidden = this._hidden();
        this._hidden.set(false);
        this._play(false, instant, delay);
        if (wasHidden) this.revealedChange.emit(true);
    }

    /** Hides the element, at once or leaving. */
    private _hide(instant: boolean): void {
        this._hidden.set(true);
        this._play(true, instant, 0);
    }

    /** Moves the element into or out of its waiting pose, at once or from where it is. */
    private _play(hide: boolean, instant: boolean, delay: number): void {
        const host = this._host;
        const classes = host.classList;
        const view = this._document.defaultView;
        const canAnimate = typeof host.animate === 'function' && !!view?.getComputedStyle;
        if (instant || !canAnimate || !view) {
            _readThenWrite(() => () => {
                this._stopPlaying();
                classes.toggle(HIDDEN, hide);
            });
            return;
        }

        // Reads the current pose and duration; batched elements read first, see `_batchStyles`.
        _readThenWrite(() => {
            const style = view.getComputedStyle(host);
            // One keyframe at offset 0; it ends where the stylesheet puts the element.
            const from: Keyframe = { offset: 0 };
            for (const property of POSE) {
                const value = style.getPropertyValue(property);
                if (hide && !this._posed.has(property)) continue;
                if (!hide && value && !AT_REST[property].includes(value)) {
                    this._posed.add(property);
                }
                if (this._posed.has(property) && value) from[property] = value;
            }
            const phase = hide ? 'exit' : 'enter';
            const duration = parseCssTime(
                style.getPropertyValue(`--_scroll-animation-${phase}-duration`)
            );
            const easing = style.getPropertyValue(`--_scroll-animation-${phase}-easing`).trim();
            return () => this._move(hide, from, duration, easing, delay);
        });
    }

    /** Moves the element from a pose into the stylesheet's. */
    private _move(
        hide: boolean,
        from: Keyframe,
        duration: number,
        easing: string,
        delay: number
    ): void {
        const host = this._host;
        const classes = host.classList;
        this._stopPlaying();
        // The element's own transitions stay out of the move.
        classes.add(MOVING);
        classes.toggle(HIDDEN, hide);
        if (duration <= 0 && delay <= 0) {
            classes.remove(MOVING);
            return;
        }
        let playing: Animation;
        try {
            playing = host.animate([from], {
                duration: Math.max(0, duration),
                delay: hide ? 0 : delay,
                easing: easing && !easing.includes('var(') ? easing : 'ease-out',
                fill: 'backwards'
            });
        } catch {
            classes.remove(MOVING);
            return;
        }
        this._playing = playing;
        const settle = () => {
            if (this._playing !== playing) return;
            this._playing = null;
            classes.remove(MOVING);
        };
        playing.addEventListener('finish', settle);
        playing.addEventListener('cancel', settle);
    }

    /** Ends the playing move where it is meant to end. */
    private _stopPlaying(): void {
        const playing = this._playing;
        this._playing = null;
        playing?.cancel();
        this._host.classList.remove(MOVING);
    }

    /** Watches the element cross the line. Returns the function that stops it. */
    private _watch(
        scroller: HTMLElement | null,
        axis: _ScrollAxis,
        offset: string,
        once: boolean
    ): () => void {
        this._scrubMode.set(null);
        // Revealed for good: a change of input has nothing left to watch for.
        if (once && !this._hidden()) return () => {};
        const rtl = _isRtl(this._host);
        let first = true;
        let stop = () => {};
        stop = this._watcher.observe(
            this._host,
            scroller,
            _revealMargin(offset, axis, rtl),
            entry => {
                const isFirst = first;
                first = false;
                const visible = _visibleBox(scroller, this._document);
                const box = entry.boundingClientRect;
                if (entry.isIntersecting) {
                    // Past the line, or jumped past it.
                    if (once) stop();
                    if (!this._hidden()) return;
                    if (_isPast(box, visible, axis, rtl)) {
                        // Already scrolled past, as when the page opens part way down.
                        this._show(true);
                    } else if (isFirst && this._watcher.hydrating && _isShowing(box, visible)) {
                        // Server-rendered and already seen.
                        this._show(true);
                    } else if (this._group) {
                        this._group._queue(this);
                    } else {
                        this._arrive(this._ownDelay());
                    }
                } else if (!once && !this._hidden()) {
                    // Back before the line: leaves in reverse while it shows.
                    this._hide(!_isShowing(box, visible));
                    this.revealedChange.emit(false);
                }
            }
        );
        return () => stop();
    }

    /** Ties the arrival to the scroll. Returns the function that stops it. */
    private _startScrub(
        scroller: HTMLElement | null,
        axis: _ScrollAxis,
        scrub: ScrollAnimationScrub
    ): () => void {
        this._stopPlaying();
        this._host.classList.remove(HIDDEN);
        this._hidden.set(false);
        const lag = typeof scrub === 'number' ? scrub : 0;
        if (
            lag <= 0 &&
            _supportsViewTimeline(this._document) &&
            _timelineFollows(this._host, scroller)
        ) {
            this._scrubMode.set('timeline');
            // Only elements within a screen of view run a timeline; further down they wait,
            // and scrolled past they rest where they arrived.
            const rtl = _isRtl(this._host);
            const classes = this._host.classList;
            const stop = this._watcher.observe(this._host, scroller, '100%', entry => {
                const near = entry.isIntersecting;
                const ahead =
                    !near &&
                    !_isPast(
                        entry.boundingClientRect,
                        _visibleBox(scroller, this._document),
                        axis,
                        rtl
                    );
                classes.toggle(HIDDEN, ahead);
                this._scrubNear.set(near);
            });
            return () => {
                stop();
                classes.remove(HIDDEN);
                this._scrubNear.set(true);
                this._scrubMode.set(null);
            };
        }

        // From script: the same progress, measured once per frame while showing.
        this._scrubMode.set('script');
        const view = this._document.defaultView;
        const style = this._host.style;
        const rtl = _isRtl(this._host);
        const measure = () => {
            const visible = _visibleBox(scroller, this._document);
            const box = _layoutBox(this._host);
            return clamp(_coverProgress(box, visible, axis, rtl) / SCRUB_RANGE, 0, 1);
        };
        const write = (value: number) =>
            style.setProperty('--_scroll-animation-scrub', String(Math.round(value * 1e4) / 1e4));

        let shown = measure();
        let target = shown;
        let frame = 0;
        let last = 0;
        // A fifth of the lag is the time constant: 99% there within the lag.
        const constant = lag / 5;
        const step = () => {
            frame = 0;
            const now = view?.performance?.now() ?? Date.now();
            const elapsed = last ? Math.min(now - last, 100) : 16;
            last = now;
            shown += (target - shown) * (1 - Math.exp(-elapsed / constant));
            if (Math.abs(target - shown) < 0.002) shown = target;
            write(shown);
            if (shown !== target) frame = requestFrame(view, step);
            else last = 0;
        };
        const update = () => {
            target = measure();
            if (lag <= 0) {
                shown = target;
                write(shown);
            } else if (!frame && shown !== target) {
                frame = requestFrame(view, step);
            }
        };

        let stopScroll: (() => void) | null = null;
        const stopObserve = this._watcher.observe(this._host, scroller, '25%', entry => {
            if (entry.isIntersecting && !stopScroll) {
                stopScroll = this._watcher.onScroll(scroller, update);
            } else if (!entry.isIntersecting && stopScroll) {
                // A last measure, so it rests where it left.
                update();
                stopScroll();
                stopScroll = null;
            }
        });
        write(shown);
        return () => {
            stopObserve();
            stopScroll?.();
            cancelFrame(view, frame);
            style.removeProperty('--_scroll-animation-scrub');
            this._scrubMode.set(null);
        };
    }
}
