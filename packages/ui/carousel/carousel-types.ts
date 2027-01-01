import { InjectionToken, Signal } from '@angular/core';
import { durationAttribute, oneOfAttribute, optionalNumberAttribute } from '@durusu/base/utils';
import { CarouselSlide } from './carousel-slide';

/** Possible ways one slide gives way to the next. */
export type CarouselEffect = 'slide' | 'parallax' | 'depth' | 'fade';

/** Possible placements of the previous and next buttons. */
export type CarouselNavigation = 'overlay' | 'outside' | 'none';

/** Possible position indicators under the slides. */
export type CarouselIndicators = 'dots' | 'counter' | 'none';

/** Possible edges at which a slide comes to rest. */
export type CarouselAlign = 'start' | 'center';

/** Number of slides in view, possibly fractional, or `'auto'` to size slides by content. */
export type CarouselSlidesPerView = number | 'auto';

/** Settings that apply from a carousel width upward, in pixels. */
export interface CarouselBreakpoint {
    /** Number of slides in view. */
    slidesPerView?: CarouselSlidesPerView;
    /** Number of slides a move advances. */
    slidesPerMove?: number;
    /** Whether the edge of the next slide shows. */
    peek?: boolean;
}

/** Breakpoints keyed by the carousel's own width, in pixels. */
export type CarouselBreakpoints = Readonly<Record<number, CarouselBreakpoint>>;

/** Possible causes of a move. */
export type CarouselMoveSource =
    'navigation' | 'indicator' | 'keyboard' | 'autoplay' | 'gesture' | 'api';

/** Event emitted once a move settles on a new slide. */
export interface CarouselSlideChange {
    /** Index of the slide at rest. */
    readonly index: number;
    /** Index of the slide at rest before the move. */
    readonly previousIndex: number;
    /** Index of the slide's page. */
    readonly page: number;
    /** Cause of the move. */
    readonly source: CarouselMoveSource;
}

/** Context of an `ng-template[carouselIndicator]`. */
export interface CarouselIndicatorContext {
    /** Index of the page. */
    readonly $implicit: number;
    /** Index of the page's first slide. */
    readonly start: number;
    /** Whether the page is current. */
    readonly current: boolean;
    /** Accessible name of the indicator. */
    readonly label: string;
}

/**
 * Carousel API used by its slides.
 * @docs-private
 */
export interface CarouselRef {
    readonly _effect: Signal<CarouselEffect>;
    /** Index of the slide at rest. */
    readonly _current: Signal<number>;
    readonly _count: Signal<number>;
    /** Returns a slide's index. */
    _indexOf(slide: unknown): number;
    /** Whether a slide is in view. */
    _inView(index: number): boolean;
    /** Whether a slide is near enough to render its lazy content. */
    _near(index: number): boolean;
    _slideLabel(index: number, label: string): string;
    readonly _slideRole: string;
}

/**
 * Injection token used to provide the carousel to its slides.
 * @docs-private
 */
export const DURUSU_CAROUSEL = new InjectionToken<CarouselRef>('DURUSU_CAROUSEL');

/**
 * Injection token used to provide a slide to its parts.
 * @docs-private
 */
export const DURUSU_CAROUSEL_SLIDE = new InjectionToken<CarouselSlide>('DURUSU_CAROUSEL_SLIDE');

/** Input value types every transform accepts as unset. */
type Unset = null | undefined;

/** Words an `effect` accepts. */
const EFFECTS: Readonly<Record<CarouselEffect, true>> = {
    slide: true,
    parallax: true,
    depth: true,
    fade: true
};

/** Words a `navigation` accepts. */
const NAVIGATIONS: Readonly<Record<CarouselNavigation, true>> = {
    overlay: true,
    outside: true,
    none: true
};

/** Words an `indicators` accepts. */
const INDICATORS: Readonly<Record<CarouselIndicators, true>> = {
    dots: true,
    counter: true,
    none: true
};

/** Words an `align` accepts. */
const ALIGNMENTS: Readonly<Record<CarouselAlign, true>> = { start: true, center: true };

/**
 * Transforms an input value to a `CarouselEffect`, or to `undefined`.
 * @docs-private
 */
export function carouselEffectAttribute(value: CarouselEffect | Unset): CarouselEffect | undefined {
    return oneOfAttribute(EFFECTS, value, 'effect');
}

/**
 * Transforms an input value to a `CarouselNavigation`, or to `undefined`.
 * @docs-private
 */
export function carouselNavigationAttribute(
    value: CarouselNavigation | Unset
): CarouselNavigation | undefined {
    return oneOfAttribute(NAVIGATIONS, value, 'navigation');
}

/**
 * Transforms an input value to a `CarouselIndicators`, or to `undefined`.
 * @docs-private
 */
export function carouselIndicatorsAttribute(
    value: CarouselIndicators | Unset
): CarouselIndicators | undefined {
    return oneOfAttribute(INDICATORS, value, 'indicators');
}

/**
 * Transforms an input value to a `CarouselAlign`, `start` when unset.
 * @docs-private
 */
export function carouselAlignAttribute(value: CarouselAlign | Unset): CarouselAlign {
    return oneOfAttribute(ALIGNMENTS, value, 'align') ?? 'start';
}

/**
 * Transforms `autoplay` to an interval in milliseconds, `true` for the config's, or 0 for off.
 * @docs-private
 */
export function carouselAutoplayAttribute(value: number | string | boolean | Unset): number | true {
    if (value === '' || value === true || value === 'true') return true;
    if (value == null || value === false || value === 'false') return 0;
    return durationAttribute(value) ?? 0;
}

/**
 * Transforms a count of slides or thumbnails to a whole number, rounded down,
 * or to `undefined` when it is under `least`.
 * @docs-private
 */
export function carouselCountAttribute(
    value: number | string | Unset,
    least: number
): number | undefined {
    const number = optionalNumberAttribute(value);
    return number !== undefined && number >= least ? Math.floor(number) : undefined;
}

/**
 * Transforms the slides in view to a number over 0, possibly fractional, or `'auto'`.
 * Anything else is one slide.
 * @docs-private
 */
export function slidesPerViewAttribute(
    value: CarouselSlidesPerView | string | Unset
): CarouselSlidesPerView {
    if (value === 'auto') return 'auto';
    const number = optionalNumberAttribute(value);
    return number !== undefined && number > 0 ? number : 1;
}

/**
 * Transforms a slide's span to a whole number of at least 1.
 * @docs-private
 */
export function spanAttribute(value: number | string | Unset): number {
    return carouselCountAttribute(value, 1) ?? 1;
}
