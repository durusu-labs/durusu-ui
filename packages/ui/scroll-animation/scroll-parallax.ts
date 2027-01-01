import {
    afterNextRender,
    computed,
    Directive,
    DOCUMENT,
    effect,
    ElementRef,
    inject,
    input,
    isDevMode,
    PLATFORM_ID,
    signal,
    untracked
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { SharedResizeObserver } from '@durusu/base/observers';
import { clamp, devWarning, StylesRegistry, optionalNumberAttribute } from '@durusu/base/utils';
import { MotionService } from '@durusu/base/motion';
import { classMap } from '@durusu/ui/common';
import { parallaxRateWarning } from './scroll-animation-errors';
import { _ScrollAnimationStylesLoader } from './scroll-animation-styles-loader';
import { ScrollAnimationContainer } from './scroll-animation-types';
import {
    _axisOf,
    _coverProgress,
    _isPast,
    _isRtl,
    _ScrollAxis,
    _scrollerOf,
    _ScrollWatcher,
    _supportsViewTimeline,
    _timelineFollows,
    _visibleBox
} from './scroll-watcher';

/** How the parallax runs: on a CSS `view()` timeline, or from script. */
type ParallaxMode = 'timeline' | 'script';

/** Rate when the attribute is empty: a fifth slower than the scroll. */
const DEFAULT_RATE = 0.2;

/** Transforms the rate to a number within -1 to 1. Blank is the default rate. */
function rateAttribute(value: number | string | null | undefined): number {
    const rate = optionalNumberAttribute(value);
    if (rate === undefined) return DEFAULT_RATE;
    const held = clamp(rate, -1, 1);
    if (held !== rate && isDevMode()) devWarning(parallaxRateWarning(value));
    return held;
}

/** Directive that moves an element at a different speed from the scroll: parallax. */
@Directive({
    selector: '[scrollParallax]',
    exportAs: 'scrollParallax',
    host: {
        '[class]': '_hostClasses()',
        '[style.--_parallax-rate]': 'rate()',
        '[style.--_parallax-viewport]': '_viewport()'
    }
})
export class ScrollParallax {
    private readonly _document = inject(DOCUMENT);
    private readonly _watcher = inject(_ScrollWatcher);
    private readonly _resizeObserver = inject(SharedResizeObserver);
    private readonly _motion = inject(MotionService);
    private readonly _browser = isPlatformBrowser(inject(PLATFORM_ID));
    private readonly _host: HTMLElement = inject(ElementRef).nativeElement;

    /** How much the element lags behind the scroll, from `-1` to `1`. Empty is `0.2`. */
    readonly rate = input<number, number | string | null | undefined>(DEFAULT_RATE, {
        alias: 'scrollParallax',
        transform: rateAttribute
    });

    /** Scroller of the element: an element, a `durusu-scroll-area`, or `null` for the page. */
    readonly container = input<ScrollAnimationContainer>(null);

    /** How the movement runs. */
    private readonly _mode = signal<ParallaxMode | null>(null);

    /** Axis the scroller scrolls along. */
    private readonly _axis = signal<_ScrollAxis>('block');

    /** End the layer is held at when over a screen from view, or `null` within one. */
    private readonly _far = signal<'before' | 'after' | null>(null);

    /** Measured visible size of a scroller; the page's is the viewport in the stylesheet. */
    protected readonly _viewport = signal<string | null>(null);

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-scroll-parallax',
            modifiers: [
                ['timeline', this._mode() === 'timeline'],
                ['before', this._mode() === 'timeline' && this._far() === 'before'],
                ['after', this._mode() === 'timeline' && this._far() === 'after'],
                ['script', this._mode() === 'script'],
                ['inline', this._mode() !== null && this._axis() === 'inline']
            ]
        })
    );

    constructor() {
        inject(StylesRegistry).register(_ScrollAnimationStylesLoader);
        if (!this._browser || !this._watcher.supported) return;

        const rendered = signal(false);
        afterNextRender({ read: () => rendered.set(true) });
        effect(onCleanup => {
            if (!rendered() || !this._motion.animate()) return;
            const scroller = _scrollerOf(this.container());
            onCleanup(untracked(() => this._start(scroller)));
        });
    }

    /** Starts the movement. Returns the function that stops it. */
    private _start(scroller: HTMLElement | null): () => void {
        const stops: Array<() => void> = [];
        const axis = _axisOf(scroller);
        this._axis.set(axis);
        if (scroller) {
            const measure = () =>
                this._viewport.set(
                    `${axis === 'inline' ? scroller.clientWidth : scroller.clientHeight}px`
                );
            stops.push(this._resizeObserver.observe(scroller, measure));
            measure();
        }

        if (_supportsViewTimeline(this._document) && _timelineFollows(this._host, scroller)) {
            this._mode.set('timeline');
            // Only layers within a screen of view run a timeline;
            // further away they're held at an end, so the box stays put and the observer doesn't
            // flip back.
            const rtl = _isRtl(this._host);
            stops.push(
                this._watcher.observe(this._host, scroller, '100%', entry => {
                    if (entry.isIntersecting) {
                        this._far.set(null);
                    } else {
                        const visible = _visibleBox(scroller, this._document);
                        const past = _isPast(entry.boundingClientRect, visible, axis, rtl);
                        this._far.set(past ? 'after' : 'before');
                    }
                }),
                () => this._far.set(null)
            );
        } else {
            this._mode.set('script');
            stops.push(this._runFromScript(scroller, axis));
        }
        return () => {
            for (const stop of stops) stop();
            this._mode.set(null);
            this._viewport.set(null);
        };
    }

    /** Computes the progress once per frame while the element shows. */
    private _runFromScript(scroller: HTMLElement | null, axis: _ScrollAxis): () => void {
        const style = this._host.style;
        const rtl = _isRtl(this._host);
        let progress = 0.5;
        const update = () => {
            const visible = _visibleBox(scroller, this._document);
            const box = this._host.getBoundingClientRect();
            const size = axis === 'block' ? box.height : box.width;
            const travel = (axis === 'block' ? visible.height : visible.width) + size;
            // The drawn box is moved by `(progress - 0.5) × rate × travel`, mirrored in RTL;
            // its layout place is unmoved.
            const sign = axis === 'inline' && rtl ? -1 : 1;
            const shift = sign * (progress - 0.5) * this.rate() * travel;
            progress = clamp(_coverProgress(box, visible, axis, rtl, shift), 0, 1);
            style.setProperty('--_scroll-animation-progress', String(progress));
        };
        let stopScroll: (() => void) | null = null;
        const stopObserve = this._watcher.observe(this._host, scroller, '25%', entry => {
            if (entry.isIntersecting && !stopScroll) {
                stopScroll = this._watcher.onScroll(scroller, update);
            } else if (!entry.isIntersecting && stopScroll) {
                stopScroll();
                stopScroll = null;
            }
        });
        return () => {
            stopObserve();
            stopScroll?.();
            style.removeProperty('--_scroll-animation-progress');
        };
    }
}
