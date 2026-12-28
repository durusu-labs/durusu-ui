import { Pipe, PipeTransform } from '@angular/core';

/** Options for `formatAvatarInitials()` and the `avatarInitials` pipe. */
export interface AvatarInitialsOptions {
    /** Locale used to upper-case the initials. Defaults to the browser's. */
    locale?: string | undefined;
}

/** `Intl.Segmenter` typings, for TypeScript `lib` targets older than ES2022. */
interface GraphemeSegmenter {
    segment(text: string): Iterable<{ segment: string }>;
}

/** Platform's `Intl.Segmenter`, if supported. */
const Segmenter = (
    Intl as unknown as {
        Segmenter?: new (
            locale: undefined,
            options: { granularity: 'grapheme' }
        ) => GraphemeSegmenter;
    }
).Segmenter;

/** Splits text into graphemes. Built once, as building one is slow. */
const segmenter = Segmenter && new Segmenter(undefined, { granularity: 'grapheme' });

/** Matches an aside in brackets, such as "(she/her)". */
const ASIDE = /\([^()]*\)|\[[^[\]]*\]/g;

/** Matches punctuation and invisible characters before a word's first letter, such as in "@ada". */
const LEADING_MARKS = /^[\p{P}\p{C}]+/u;

/** Gets the first grapheme of a word. */
function firstGrapheme(word: string): string {
    // Only the first one is split off, however long the word is.
    if (segmenter) for (const { segment } of segmenter.segment(word)) return segment;
    return Array.from(word)[0] ?? '';
}

/** Splits a name into its words, without the marks that they start with. */
function wordsOf(name: string): string[] {
    return name
        .split(/\s+/)
        .map(word => word.replace(LEADING_MARKS, ''))
        .filter(Boolean);
}

/**
 * Gets a name's initials from its first and last words, e.g. "Sarah Connor" gives "SC". 
 * Skips asides in brackets and the punctuation around words.
 */
export function formatAvatarInitials(
    name: string | null | undefined,
    options: AvatarInitialsOptions = {}
): string {
    const text = name ?? '';
    const named = wordsOf(text.replace(ASIDE, ' '));
    // A name that is all in brackets is still a name.
    const words = named.length > 0 ? named : wordsOf(text);
    const ends = words.length > 1 ? [words[0], words[words.length - 1]] : words;
    return ends.map(firstGrapheme).join('').toLocaleUpperCase(options.locale);
}

/** Pipe that gets a name's initials, like `formatAvatarInitials()`. */
@Pipe({ name: 'avatarInitials' })
export class AvatarInitialsPipe implements PipeTransform {
    transform(name: string | null | undefined, locale?: string): string {
        return formatAvatarInitials(name, { locale });
    }
}
