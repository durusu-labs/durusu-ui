import { rootNodeOf } from '@durusu/base/platform';
/** Possible layout directions, left to right, or right to left. */
export type Direction = 'ltr' | 'rtl';

/** Language subtags of BCP 47 whose default script is written right to left. */
const RTL_LANGUAGES = new Set([
    'ar',
    'arc',
    'azb',
    'bal',
    'ckb',
    'dv',
    'fa',
    'glk',
    'he',
    'iw',
    'ji',
    'ks',
    'lrc',
    'mzn',
    'nqo',
    'pnb',
    'prs',
    'ps',
    'sd',
    'sdh',
    'skr',
    'syr',
    'ug',
    'ur',
    'yi'
]);

/** Script subtags of BCP 47 for scripts written right to left. */
const RTL_SCRIPTS = new Set([
    'adlm',
    'arab',
    'hebr',
    'mand',
    'mend',
    'nkoo',
    'rohg',
    'samr',
    'syrc',
    'thaa',
    'yezi'
]);

/** Values HTML's `dir` attribute recognises. */
const VALID_DIR_VALUES = new Set(['ltr', 'rtl', 'auto']);

/** Whether a value is one that HTML's `dir` attribute recognises. */
export function isDirValue(value: string | null | undefined): boolean {
    return !!value && VALID_DIR_VALUES.has(value.toLowerCase());
}

/** Whether a BCP 47 locale is written right to left. */
export function isRtlLocale(locale: string): boolean {
    const subtags = (locale || '').toLowerCase().split(/[-_]/);
    const language = subtags[0];
    // A singleton first subtag marks a private use or grandfathered tag.
    if (!language || language.length === 1) return false;
    const singleton = subtags.findIndex((subtag, index) => index > 0 && subtag.length === 1);
    const head = singleton === -1 ? subtags : subtags.slice(0, singleton);
    const script = head.find((subtag, index) => index > 0 && /^[a-z]{4}$/.test(subtag));
    return script ? RTL_SCRIPTS.has(script) : RTL_LANGUAGES.has(language);
}

/** Resolves a `dir` value to a direction. */
export function resolveDirection(rawDirection: string | null | undefined): Direction {
    const value = rawDirection?.toLowerCase() ?? '';
    if (value === 'auto') {
        const locale = typeof navigator !== 'undefined' ? navigator.language : '';
        return isRtlLocale(locale) ? 'rtl' : 'ltr';
    }
    return value === 'rtl' ? 'rtl' : 'ltr';
}

/** `nodeType` of a document fragment, which a shadow root is. */
const DOCUMENT_FRAGMENT_NODE = 11;

/** Gets the host of the shadow root `node` is the top element of, or `null`. */
function shadowHostOf(node: Element): Element | null {
    const root = rootNodeOf(node);
    // Told by its type: a detached `<a>` is its own root, and has a `host` too, its URL's.
    return root.nodeType === DOCUMENT_FRAGMENT_NODE
        ? ((root as Partial<ShadowRoot>).host ?? null)
        : null;
}

/** Gets the direction in effect at an element, from the DOM alone. */
export function getDirection(element: Element | null | undefined): Direction {
    let node: Element | null = element ?? null;
    while (node) {
        const directionAttribute = node.getAttribute('dir');
        if (isDirValue(directionAttribute)) {
            // `auto` takes the direction of the element's own text, as the browser does, not the
            // locale's.
            return directionAttribute?.toLowerCase() === 'auto'
                ? autoDirection(node)
                : resolveDirection(directionAttribute);
        }
        // Direction inherits through the flat tree, so slotted content from its slot,
        // and shadow content from its host.
        node = node.assignedSlot ?? node.parentElement ?? shadowHostOf(node);
    }
    const ownerDocument = element?.ownerDocument;
    return resolveDocumentDirection(ownerDocument?.body?.dir, ownerDocument?.documentElement?.dir);
}

/** Resolves the document's direction from the `dir` of `body` and of `html`, preferring `body`. */
export function resolveDocumentDirection(
    bodyDir: string | null | undefined,
    documentElementDir: string | null | undefined
): Direction {
    return resolveDirection(isDirValue(bodyDir) ? bodyDir : documentElementDir);
}

/** Blocks of the scripts written right to left, whose letters have the bidi class R or AL. */
const RTL_BLOCK =
    /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]|[\u{10800}-\u{10FFF}\u{1E800}-\u{1EFFF}]/u;

/** Letters, which are the strongly directional characters, the marks below aside. */
const LETTER = /\p{L}/u;

/** Invisible marks that are strongly right to left: RLM and ALM. */
const RTL_MARKS = new Set(['\u200F', '\u061C']);

/** Invisible mark that is strongly left to right: LRM. */
const LTR_MARK = '\u200E';

/**
 * Gets the direction of an element whose `dir` is `auto`,
 * from the first strongly directional character of its text.
 */
function autoDirection(element: Element): Direction {
    try {
        // The browser knows best, where it can say.
        if (element.matches(':dir(rtl)')) return 'rtl';
        if (element.matches(':dir(ltr)')) return 'ltr';
    } catch {
        // A DOM without `:dir()` reads the text itself.
    }
    const control = element as Partial<HTMLInputElement>;
    const name = element.nodeName.toLowerCase();
    if ((name === 'input' || name === 'textarea') && typeof control.value === 'string') {
        return firstStrongDirection(control.value) ?? 'ltr';
    }
    return textDirection(element) ?? 'ltr';
}

/**
 * Gets the direction of the first strongly directional character in an element's text,
 * skipping parts that set their own direction.
 */
function textDirection(element: Element): Direction | null {
    for (const child of Array.from(element.childNodes)) {
        if (child.nodeType === 3) {
            const found = firstStrongDirection(child.textContent ?? '');
            if (found) return found;
        } else if (child.nodeType === 1) {
            const name = child.nodeName.toLowerCase();
            const skipped =
                name === 'bdi' ||
                name === 'script' ||
                name === 'style' ||
                name === 'textarea' ||
                isDirValue((child as Element).getAttribute('dir'));
            if (skipped) continue;
            const found = textDirection(child as Element);
            if (found) return found;
        }
    }
    return null;
}

/**
 * Gets the direction of the first strongly directional character in a text,
 * or `null` when it has none.
 */
function firstStrongDirection(text: string): Direction | null {
    for (const character of text) {
        if (RTL_MARKS.has(character)) return 'rtl';
        if (character === LTR_MARK) return 'ltr';
        // Digits, marks and punctuation of a right to left script are not strong, so a text
        // such as a phone number in Arabic digits takes no direction from them.
        if (LETTER.test(character)) return RTL_BLOCK.test(character) ? 'rtl' : 'ltr';
    }
    return null;
}
