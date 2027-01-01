import { booleanAttribute, numberAttribute } from '@angular/core';
import { devWarning } from './dev-warning';
import { clamp } from './numbers';

/** Input value types every transform accepts as unset. */
type Unset = null | undefined;

/** Writes a dropped value for a warning, whatever it is. */
function describe(value: unknown): string {
    if (typeof value === 'string') return JSON.stringify(value);
    if (typeof value === 'function') return 'a function';
    try {
        return JSON.stringify(value) ?? String(value);
    } catch {
        // Values JSON refuses, such as cycles and big integers.
        return Object.prototype.toString.call(value);
    }
}

/** Warns in development that a transform dropped an input value. */
function warnDropped(input: string, value: unknown, accepts: string): void {
    devWarning(`${input} ignored ${describe(value)}. It accepts ${accepts}.`);
}

/**
 * Transforms an input value to one of a set of allowed words, trimmed. Blank text is unset, and
 * any other value is dropped with a warning.
 * @param allowed The words, as the keys of an object.
 * @param value The input value.
 * @param input The input's name, for the warning.
 */
export function oneOfAttribute<T extends string>(
    allowed: Readonly<Record<T, true>>,
    value: string | Unset,
    input: string
): T | undefined {
    if (value == null) return undefined;
    // A template can bind any type, which is dropped rather than thrown on.
    const trimmed = typeof value === 'string' ? value.trim() : undefined;
    if (trimmed === '') return undefined;
    if (trimmed !== undefined && Object.prototype.hasOwnProperty.call(allowed, trimmed)) {
        return trimmed as T;
    }
    warnDropped(input, value, `one of ${Object.keys(allowed).join(', ')}`);
    return undefined;
}

/**
 * Transforms an input value to a finite number.
 * A blank or unreadable value is unset, silently,
 * as the transforms built on it warn in their own words.
 */
export function optionalNumberAttribute(value: number | string | Unset): number | undefined {
    if (value == null || (typeof value === 'string' && value.trim() === '')) return undefined;
    // A template can bind any type; only numbers and text can hold a number.
    const number =
        typeof value === 'number' || typeof value === 'string'
            ? numberAttribute(value)
            : Number.NaN;
    return Number.isFinite(number) ? number : undefined;
}

/**
 * Gets a transform for an input with a default, which an unset value gives back. A template binds
 * null or undefined while its data is on the way, as from `users$ | async`.
 */
export function valueOr<T>(fallback: T): (value: T | Unset) => T {
    return value => value ?? fallback;
}

/** Gets a transform for a text input whose default, such as a generated ID, can't be blank. */
export function textOr(fallback: string): (value: string | Unset) => string {
    return value => value || fallback;
}

/** Gets a transform to a finite number, with a fallback for any other value. */
export function finiteNumberOr(fallback: number): (value: unknown) => number {
    return value => {
        const number = numberAttribute(value, fallback);
        return Number.isFinite(number) ? number : fallback;
    };
}

/** Transforms an input value to a whole number. A fraction is dropped with a warning. */
export function optionalIntegerAttribute(value: number | string | Unset): number | undefined {
    const number = optionalNumberAttribute(value);
    if (number === undefined || Number.isInteger(number)) return number;
    warnDropped('An integer input', value, 'a whole number');
    return undefined;
}

/** Transforms an input value to a number of 0 or more. A negative is dropped with a warning. */
export function nonNegativeNumberAttribute(value: number | string | Unset): number | undefined {
    const number = optionalNumberAttribute(value);
    if (number === undefined || number >= 0) return number;
    warnDropped('A non-negative input', value, 'a number of 0 or more');
    return undefined;
}

/** Transforms an input value to a percentage held between 0 and 100. */
export function percentAttribute(value: number | string | Unset): number | undefined {
    const number = optionalNumberAttribute(value);
    return number === undefined ? undefined : clamp(number, 0, 100);
}

/** Transforms an input value as `booleanAttribute` does, keeping unset values unset. */
export function optionalBooleanAttribute(value: boolean | string | Unset): boolean | undefined {
    return value == null ? undefined : booleanAttribute(value);
}

/** Transforms an input value to trimmed text. Blank text is unset. */
export function optionalStringAttribute(value: string | Unset): string | undefined {
    const trimmed = value == null ? '' : String(value).trim();
    return trimmed === '' ? undefined : trimmed;
}

/** Transforms an input value to milliseconds, from a number, `'300ms'` or `'0.3s'`. */
export function durationAttribute(value: number | string | Unset): number | undefined {
    if (value == null || (typeof value === 'string' && value.trim() === '')) return undefined;
    let milliseconds = Number.NaN;
    if (typeof value === 'number') {
        milliseconds = value;
    } else if (typeof value === 'string') {
        const match = /^(-?\d*\.?\d+)\s*(ms|s)?$/i.exec(value.trim());
        if (match) milliseconds = Number(match[1]) * (match[2]?.toLowerCase() === 's' ? 1000 : 1);
    }
    if (Number.isFinite(milliseconds) && milliseconds >= 0) return milliseconds;
    warnDropped('A duration input', value, "milliseconds, such as 300, '300ms' or '0.3s'");
    return undefined;
}

/** A number followed by a CSS length unit: font-relative, viewport, container or absolute. */
const CSS_LENGTH = new RegExp(
    '^-?\\d*\\.?\\d+(?:e[+-]?\\d+)?(%|px|cm|mm|q|in|pt|pc|em|rem|ex|rex|ch|rch|cap|rcap|ic|ric|lh|rlh|' +
        '[sld]?v(?:w|h|i|b|min|max)|cq(?:w|h|i|b|min|max))$',
    'i'
);

/** A plain number, read as pixels. */
const PLAIN_NUMBER = /^-?\d*\.?\d+(?:e[+-]?\d+)?$/i;

/** A CSS function that gives a length. */
const CSS_LENGTH_FUNCTION = /^(calc|min|max|clamp|var)\(.+\)$/i;

/** Transforms an input value to a CSS length, reading numbers as pixels. */
export function cssLengthAttribute(value: number | string | Unset): string | undefined {
    if (value == null || (typeof value === 'string' && value.trim() === '')) return undefined;
    const text =
        typeof value === 'number'
            ? Number.isFinite(value)
                ? String(value)
                : ''
            : typeof value === 'string'
              ? value.trim()
              : '';
    if (PLAIN_NUMBER.test(text)) return Number(text) === 0 ? '0' : `${text}px`;
    if (CSS_LENGTH.test(text) || text === 'auto' || CSS_LENGTH_FUNCTION.test(text)) return text;
    warnDropped(
        'A length input',
        value,
        "a number of pixels, a CSS length such as '1.5rem', or calc()"
    );
    return undefined;
}
