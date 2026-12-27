import { afterEach, describe, expect, it } from 'vitest';
import {
    getDirection,
    isDirValue,
    isRtlLocale,
    resolveDirection,
    resolveDocumentDirection
} from './direction';

afterEach(() => {
    document.body.replaceChildren();
    document.documentElement.removeAttribute('dir');
    document.body.removeAttribute('dir');
});

/** Adds an element to a parent, with a `dir` when one is given. */
function add<K extends keyof HTMLElementTagNameMap>(
    parent: Node,
    tag: K,
    dir?: string
): HTMLElementTagNameMap[K] {
    const element = document.createElement(tag);
    if (dir !== undefined) element.setAttribute('dir', dir);
    parent.appendChild(element);
    return element;
}

describe('isDirValue', () => {
    it('accepts the three values of the dir attribute, in any case', () => {
        for (const value of ['ltr', 'rtl', 'auto', 'RTL', 'Auto']) {
            expect(isDirValue(value), value).toBe(true);
        }
    });

    it('refuses anything else', () => {
        for (const value of ['', ' rtl', 'rtl ', 'right', 'inherit', null, undefined]) {
            expect(isDirValue(value), String(value)).toBe(false);
        }
    });
});

describe('resolveDirection', () => {
    it('reads rtl in any case, and everything else as ltr', () => {
        expect(resolveDirection('rtl')).toBe('rtl');
        expect(resolveDirection('RTL')).toBe('rtl');
        expect(resolveDirection('ltr')).toBe('ltr');
        expect(resolveDirection('')).toBe('ltr');
        expect(resolveDirection('sideways')).toBe('ltr');
        expect(resolveDirection(null)).toBe('ltr');
        expect(resolveDirection(undefined)).toBe('ltr');
    });

    it('resolves auto from the language of the browser', () => {
        const language = Object.getOwnPropertyDescriptor(navigator, 'language');
        try {
            Object.defineProperty(navigator, 'language', { configurable: true, value: 'he-IL' });
            expect(resolveDirection('auto')).toBe('rtl');
            expect(resolveDirection('AUTO')).toBe('rtl');
            Object.defineProperty(navigator, 'language', { configurable: true, value: 'sw-KE' });
            expect(resolveDirection('auto')).toBe('ltr');
        } finally {
            if (language) Object.defineProperty(navigator, 'language', language);
            else delete (navigator as { language?: string }).language;
        }
    });
});

describe('resolveDocumentDirection', () => {
    it('prefers the body, and falls back to the root element', () => {
        expect(resolveDocumentDirection('rtl', 'ltr')).toBe('rtl');
        expect(resolveDocumentDirection('ltr', 'rtl')).toBe('ltr');
        expect(resolveDocumentDirection('', 'rtl')).toBe('rtl');
        expect(resolveDocumentDirection('bogus', 'rtl')).toBe('rtl');
        expect(resolveDocumentDirection(null, undefined)).toBe('ltr');
    });
});

describe('getDirection', () => {
    it('is ltr where nothing sets a direction', () => {
        expect(getDirection(add(document.body, 'div'))).toBe('ltr');
        expect(getDirection(null)).toBe('ltr');
        expect(getDirection(undefined)).toBe('ltr');
    });

    it('takes the direction of the element itself', () => {
        expect(getDirection(add(document.body, 'div', 'rtl'))).toBe('rtl');
        expect(getDirection(add(document.body, 'div', 'RTL'))).toBe('rtl');
        expect(getDirection(add(document.body, 'div', 'ltr'))).toBe('ltr');
    });

    it('takes the direction of the nearest ancestor that sets one', () => {
        const outer = add(document.body, 'section', 'rtl');
        const middle = add(outer, 'div', 'ltr');
        const inner = add(middle, 'span');
        expect(getDirection(inner)).toBe('ltr');
        expect(getDirection(add(outer, 'span'))).toBe('rtl');
    });

    it('passes over an empty or unknown dir, as the browser does', () => {
        const outer = add(document.body, 'section', 'rtl');
        expect(getDirection(add(outer, 'div', ''))).toBe('rtl');
        expect(getDirection(add(outer, 'div', 'bogus'))).toBe('rtl');
    });

    it('falls back to the body, then to the root element', () => {
        const element = add(document.body, 'div');
        document.documentElement.setAttribute('dir', 'rtl');
        expect(getDirection(element)).toBe('rtl');
        document.body.setAttribute('dir', 'ltr');
        expect(getDirection(element)).toBe('ltr');
    });

    it('reads an element outside the page from its document', () => {
        document.documentElement.setAttribute('dir', 'rtl');
        const detached = document.createElement('div');
        expect(getDirection(detached)).toBe('rtl');
        expect(getDirection(add(detached, 'span'))).toBe('rtl');
        detached.setAttribute('dir', 'ltr');
        expect(getDirection(detached.firstElementChild)).toBe('ltr');
    });

    it("reads a link outside the page, whose `host` is its URL's", () => {
        document.documentElement.dir = 'rtl';
        const link = document.createElement('a');
        link.href = 'https://example.com/page';

        expect(link.host).toBe('example.com');
        expect(getDirection(link)).toBe('rtl');
        expect(getDirection(link.appendChild(document.createElement('span')))).toBe('rtl');
    });

    it('takes the direction of the host inside a shadow root', () => {
        const host = add(document.body, 'div', 'rtl');
        const shadow = host.attachShadow({ mode: 'open' });
        expect(getDirection(add(shadow, 'span'))).toBe('rtl');
    });

    it('takes the direction of the slot a child is shown in', () => {
        const host = add(document.body, 'div', 'ltr');
        const shadow = host.attachShadow({ mode: 'open' });
        const wrapper = add(shadow, 'div', 'rtl');
        add(wrapper, 'slot');
        expect(getDirection(add(host, 'span'))).toBe('rtl');
    });
});

describe('getDirection with dir="auto"', () => {
    function auto(text: string): HTMLElement {
        const element = add(document.body, 'p', 'auto');
        element.textContent = text;
        return element;
    }

    it('follows the first letter of the text', () => {
        expect(getDirection(auto('مرحبا world'))).toBe('rtl');
        expect(getDirection(auto('Hello عالم'))).toBe('ltr');
        expect(getDirection(auto('שלום'))).toBe('rtl');
    });

    it('is ltr for text with no letter in it', () => {
        expect(getDirection(auto(''))).toBe('ltr');
        expect(getDirection(auto('123 — 456'))).toBe('ltr');
    });

    it('skips digits and punctuation, in any script, on the way to the first letter', () => {
        expect(getDirection(auto('123 مرحبا'))).toBe('rtl');
        expect(getDirection(auto('٠١٢٣ hello'))).toBe('ltr');
        expect(getDirection(auto('، hello'))).toBe('ltr');
        expect(getDirection(auto('(…) שלום'))).toBe('rtl');
    });

    it('follows a direction mark before any letter', () => {
        expect(getDirection(auto('\u200F123 hello'))).toBe('rtl');
        expect(getDirection(auto('\u061C hello'))).toBe('rtl');
        expect(getDirection(auto('\u200E مرحبا'))).toBe('ltr');
    });

    it('reads letters outside the basic plane', () => {
        expect(getDirection(auto('𞤀𞤣𞤤𞤢𞤥'))).toBe('rtl');
        expect(getDirection(auto('𝒜bc'))).toBe('ltr');
    });

    it('gives its direction to what it holds', () => {
        const element = auto('مرحبا');
        expect(getDirection(add(element, 'span'))).toBe('rtl');
    });

    it('skips the parts that set their own direction, and bdi, script and style', () => {
        const element = add(document.body, 'p', 'auto');
        add(element, 'span', 'rtl').textContent = 'مرحبا';
        add(element, 'bdi').textContent = 'مرحبا';
        // Typed as data, so that the test's DOM does not run it.
        const script = add(element, 'script');
        script.type = 'application/json';
        script.textContent = '"مرحبا"';
        add(element, 'style').textContent = 'مرحبا';
        add(element, 'textarea').textContent = 'مرحبا';
        add(add(element, 'em'), 'b').textContent = 'deep';
        expect(getDirection(element)).toBe('ltr');
    });

    it('reads the value of an input and of a textarea', () => {
        const input = add(document.body, 'input', 'auto');
        input.value = 'مرحبا';
        expect(getDirection(input)).toBe('rtl');
        input.value = 'hello';
        expect(getDirection(input)).toBe('ltr');
        input.value = '';
        expect(getDirection(input)).toBe('ltr');
        const textarea = add(document.body, 'textarea', 'AUTO');
        textarea.value = 'שלום';
        expect(getDirection(textarea)).toBe('rtl');
    });
});

describe('isRtlLocale', () => {
    it('knows the languages written right to left by default', () => {
        for (const locale of ['ar', 'he', 'fa', 'ur', 'ps', 'yi', 'dv', 'ckb', 'ar-EG', 'he_IL']) {
            expect(isRtlLocale(locale), locale).toBe(true);
        }
    });

    it('knows the others are left to right', () => {
        for (const locale of ['en', 'sw-KE', 'fr-FR', 'zh-Hant-TW', 'ja', 'az', 'ku']) {
            expect(isRtlLocale(locale), locale).toBe(false);
        }
    });

    it('lets an explicit script decide over the language', () => {
        expect(isRtlLocale('az-Arab')).toBe(true);
        expect(isRtlLocale('ku-Arab-IQ')).toBe(true);
        expect(isRtlLocale('ar-Latn')).toBe(false);
        expect(isRtlLocale('he-Latn-IL')).toBe(false);
        expect(isRtlLocale('pa-Arab-PK')).toBe(true);
    });

    it('ignores case and reads only up to the first extension', () => {
        expect(isRtlLocale('AR-eg')).toBe(true);
        expect(isRtlLocale('en-u-nu-arab')).toBe(false);
        expect(isRtlLocale('ar-u-nu-latn')).toBe(true);
        expect(isRtlLocale('en-x-arab')).toBe(false);
    });

    it('gives no direction to private use tags, empty text or nonsense', () => {
        for (const locale of ['', 'x-arab', 'i-hebr', '-', '--', 'a', '123']) {
            expect(isRtlLocale(locale), locale).toBe(false);
        }
        expect(isRtlLocale(null as unknown as string)).toBe(false);
        expect(isRtlLocale(undefined as unknown as string)).toBe(false);
    });
});
