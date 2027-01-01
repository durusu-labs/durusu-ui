/** Scroller of the sections: an element, a `durusu-scroll-area`, or `null` for the page. */
export type ScrollspyContainer = HTMLElement | { readonly viewport: HTMLElement } | null;

/** Options of `Scrollspy.scrollTo()`. */
export interface ScrollspyScrollOptions {
    /** Scroll behaviour. Defaults to `smooth`; always `auto` when motion is reduced or off. */
    behavior?: ScrollBehavior;
    /** Whether focus moves to the section's heading. Defaults to `false`. */
    focus?: boolean;
}
