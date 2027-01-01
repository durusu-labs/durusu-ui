/** Possible effects of an arriving element. Each fades in; all but `fade` add one movement. */
export type ScrollAnimationEffect = 'fade' | 'rise' | 'slide-start' | 'slide-end' | 'scale';

/** Values the `durusuScrollAnimation` attribute takes: an effect, or empty for the default. */
export type ScrollAnimationEffectAttribute = ScrollAnimationEffect | '' | null | undefined;

/** Scroller of animated content: an element, a `durusu-scroll-area`, or `null` for the page. */
export type ScrollAnimationContainer = HTMLElement | { readonly viewport: HTMLElement } | null;

/** Scrub mode: `true` ties it to the scroll, a number of ms lags behind, `false` plays alone. */
export type ScrollAnimationScrub = boolean | number;

/**
 * Values a boolean input takes: a binding, or a static attribute's string.
 * @docs-private
 */
export type BooleanInput = boolean | string | null | undefined;
