import { defineConfig, resetInvalidNumbers } from '@durusu/base/config';
import { Size } from '@durusu/ui/common';
import { ScrollAnimationEffect } from './scroll-animation-types';

/** Object that can be used to configure the default options for the scroll animation. */
export interface ScrollAnimationConfig {
    /** Effect an element arrives with. Defaults to `rise`. */
    effect: ScrollAnimationEffect;
    /** Distance it travels, or grows by with `scale`. Defaults to `medium`. */
    distance: Size;
    /** Distance above the scroller's far edge that reveals an element. Defaults to `'10%'`. */
    offset: number | string;
    /** Whether an element is revealed only once, else it hides on leaving. Defaults to `true`. */
    once: boolean;
    /** Delay in milliseconds between group members revealed together. Defaults to `80`. */
    stagger: number;
}

/** Default scroll animation options. */
const DEFAULTS: ScrollAnimationConfig = {
    effect: 'rise',
    distance: 'medium',
    offset: '10%',
    once: true,
    stagger: 80
};

/** Config definition for the scroll animation. */
const scrollAnimationConfig = defineConfig<ScrollAnimationConfig>(
    'ScrollAnimationConfig',
    DEFAULTS,
    config => resetInvalidNumbers(config, ['stagger'], DEFAULTS, 'durusu-scroll-animation')
);

/**
 * Provides the default options for the scroll animation. Nested providers merge with their parents.
 */
export const provideScrollAnimationConfig = scrollAnimationConfig.provide;

/**
 * Injects the current scroll animation config.
 * @docs-private
 */
export const injectScrollAnimationConfig = scrollAnimationConfig.inject;
