/** Matches text that needs no folding but lower case: printable ASCII. */
const PLAIN_TEXT = /^[\x20-\x7e]*$/;

/**
 * Folds text for matching: lower case, without accents.
 * Each UTF-16 unit of the composed text stays one unit,
 * so a match's place in the folded text is its place in the label.
 */
export function fold(text: string): string {
    // Plain ASCII only needs lower case, which avoids per-character work on every key.
    if (PLAIN_TEXT.test(text)) return text.toLowerCase();
    let folded = '';
    // Composed first, so an accent written as a mark of its own folds with its letter.
    for (const unit of text.normalize('NFC').split('')) {
        const base = unit.normalize('NFD').replace(/\p{Diacritic}/gu, '');
        // A letter and its accents fold to the letter. A Hangul syllable, which also comes apart,
        // doesn't: its parts are letters, and dropping them would match other syllables.
        folded += base.length === 1 ? base.toLowerCase() : unit;
    }
    return folded;
}
