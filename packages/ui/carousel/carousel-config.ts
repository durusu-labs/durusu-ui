import { resetInvalidNumbers, defineConfig } from '@durusu/base/config';
import { Orientation } from '@durusu/ui/common';
import { CarouselEffect, CarouselIndicators, CarouselNavigation } from './carousel-types';

/** Object that can be used to configure the default options for the carousel. */
export interface CarouselConfig {
    /** Direction in which the slides run. */
    orientation: Orientation;
    /** How one slide gives way to the next. */
    effect: CarouselEffect;
    /** Placement of the previous and next buttons. */
    navigation: CarouselNavigation;
    /** Position indicator under the slides. */
    indicators: CarouselIndicators;
    /** Whether the mouse can drag the slides. */
    mouseDrag: boolean;
    /** Whether the edge of the next slide shows. */
    peek: boolean;
    /** Time each slide shows under a bare `autoplay`, in milliseconds. */
    autoplayInterval: number;
    /** Whether a user's own move stops autoplay. Keyboard focus always pauses it. */
    stopOnInteraction: boolean;
    /** Number of slides either side of the view that render lazy content early. */
    preload: number;
}

/** Text used by the carousel, provided separately for localization. */
export interface CarouselLabels {
    /** `aria-roledescription` of the carousel. */
    carousel: string;
    /** `aria-roledescription` of each slide. */
    slide: string;
    previous: string;
    next: string;
    /** Accessible name of the dots' tab list. */
    indicators: string;
    /** Name of a dot when each page is one slide. */
    slideIndicator: (position: number, total: number) => string;
    /** Name of a dot when a page holds several slides. */
    pageIndicator: (position: number, total: number) => string;
    /** Name of a slide: its own label, if any, and its position. */
    slideLabel: (position: number, total: number, label: string) => string;
    /** Announcement once a move settles. */
    status: (first: number, last: number, total: number) => string;
}

/** Default options, per the design system. */
const DEFAULTS: CarouselConfig = {
    orientation: 'horizontal',
    effect: 'slide',
    navigation: 'overlay',
    indicators: 'dots',
    mouseDrag: true,
    peek: true,
    autoplayInterval: 5000,
    stopOnInteraction: false,
    preload: 1
};

/** Config definition for the carousel. */
const carouselConfig = defineConfig<CarouselConfig>('CarouselConfig', DEFAULTS, config =>
    resetInvalidNumbers(config, ['autoplayInterval', 'preload'], DEFAULTS, 'durusu-carousel')
);

/** Label definition for the carousel. */
const carouselLabels = defineConfig<CarouselLabels>('CarouselLabels', {
    carousel: 'carousel',
    slide: 'slide',
    previous: 'Previous slide',
    next: 'Next slide',
    indicators: 'Choose slide',
    slideIndicator: (position, total) => `Slide ${position} of ${total}`,
    pageIndicator: (position, total) => `Page ${position} of ${total}`,
    slideLabel: (position, total, label) =>
        label ? `${label}, ${position} of ${total}` : `${position} of ${total}`,
    status: (first, last, total) =>
        first === last ? `Slide ${first} of ${total}` : `Slides ${first} to ${last} of ${total}`
});

/** Provides the default options for the carousel. Nested providers merge with their parents. */
export const provideCarouselConfig = carouselConfig.provide;

/** Provides the carousel's labels. Nested providers merge with their parents. */
export const provideCarouselLabels = carouselLabels.provide;

/**
 * Injects the current carousel config.
 * @docs-private
 */
export const injectCarouselConfig = carouselConfig.inject;

/**
 * Injects the current carousel labels.
 * @docs-private
 */
export const injectCarouselLabels = carouselLabels.inject;
