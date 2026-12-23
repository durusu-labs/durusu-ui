/** Every decimal digit, of any script, such as `٣` or `३`. */
const DECIMAL_DIGIT = /\p{Nd}/gu;

/** One decimal digit of any script. */
const ONE_DIGIT = /^\p{Nd}$/u;

/**
 * Writes digits of any script as ASCII digits, so `٩:٣٠` reads as `9:30`. 
 * Unicode keeps each script's digits in a run from 0 to 9, so a digit's 
 * value is its place in its run.
 * @docs-private
 */
export function asciiDigits(text: string): string {
    return text.replace(DECIMAL_DIGIT, digit => {
        const codePoint = digit.codePointAt(0) ?? 0;
        let place = 0;
        while (place < 50 && ONE_DIGIT.test(String.fromCodePoint(codePoint - place - 1))) place++;
        return String(place % 10);
    });
}

/** Marks that steer text direction or joining and show nothing, such as `U+200F`. */
const INVISIBLE_MARKS = /\p{Cf}/gu;

/**
 * Gets text ready to read numbers from: digits in ASCII and invisible marks dropped.
 * @docs-private
 */
export function readableText(text: string): string {
    return asciiDigits(text.replace(INVISIBLE_MARKS, ''));
}

/** Accents on Latin, Greek and Cyrillic letters, which people often leave out when typing. */
const ACCENTS = /(\p{Script=Latin}|\p{Script=Greek}|\p{Script=Cyrillic})\p{Mn}+/gu;

/**
 * Folds text for matching names typed in any case or without accents, 
 * so `fevrier`, `KASIM` and `Νοεμβριου` match the locale's names. Marks of other scripts,
 * such as Burmese vowels, are letters and are kept. 
 * Invisible marks, such as the Persian zero-width non-joiner, are dropped,
 * as `readableText()` drops them.
 * @docs-private
 */
export function foldText(text: string, locale: string): string {
    return text
        .replace(INVISIBLE_MARKS, '')
        .toLocaleLowerCase(locale)
        .normalize('NFD')
        .replace(ACCENTS, '$1')
        .normalize('NFC');
}
