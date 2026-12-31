import { PlainDate } from '@durusu/base/datetime';

/**
 * Slide of a page turn, of months or of weeks.
 * @docs-private
 */
export interface PageSlide {
    /** Side the new page slides in from. */
    readonly side: 'next' | 'previous';
    /** Flips on every turn, so each one starts a new animation. */
    readonly again: boolean;
}

/**
 * Gets the slide from one page's first day to another's, or the last slide where they are the same.
 * @docs-private
 */
export function turnPage(last: PageSlide | null, from: PlainDate, to: PlainDate): PageSlide | null {
    if (from === to) return last;
    return { side: to > from ? 'next' : 'previous', again: !(last?.again ?? true) };
}

/**
 * Gets a slide's classes on the element that slides, or no class for no slide.
 * @docs-private
 */
export function slideClass(element: string, slide: PageSlide | null): string {
    if (!slide) return '';
    return `${element}--slide-${slide.side}${slide.again ? ` ${element}--slide-again` : ''}`;
}
