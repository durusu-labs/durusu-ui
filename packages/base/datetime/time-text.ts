import { DateLocale, DayPeriods } from './date-locale';
import { readableText } from './locale-text';
import {
    PlainTime,
    plainTimeFromSeconds,
    plainTimeSeconds,
    SECONDS_PER_DAY,
    secondsOfDay,
    toPlainTime
} from './plain';

/** Possible clocks a time is written on: the locale's own, 12 hours or 24 hours. */
export type TimeClock = 'auto' | '12h' | '24h';

/**
 * Gets the clock a locale writes times on.
 * @docs-private
 */
export function localeClock(locale: string): '12h' | '24h' {
    // Typed here too, as `hourCycle` is only in the ES2020 `lib` and later.
    const resolved: Intl.ResolvedDateTimeFormatOptions & { hourCycle?: string } =
        new Intl.DateTimeFormat(locale, { hour: 'numeric' }).resolvedOptions();
    const cycle = resolved.hourCycle;
    return cycle === 'h11' || cycle === 'h12' ? '12h' : '24h';
}

/** Gets the `Intl.DateTimeFormat` options that write a time on a clock, with seconds when asked. */
export function timeFormatOptions(
    clock: TimeClock,
    seconds: boolean,
    locale: string
): Intl.DateTimeFormatOptions {
    const resolvedClock = clock === 'auto' ? localeClock(locale) : clock;
    return {
        // A 24-hour clock pads the hour, as every locale writing one does.
        hour: resolvedClock === '24h' ? '2-digit' : 'numeric',
        minute: '2-digit',
        hour12: resolvedClock === '12h',
        ...(seconds ? { second: '2-digit' } : {})
    };
}

/** A typed shorthand time such as `9a`, `930p`, `14h30`, `9.30 pm` or `오후 9`. */
const SHORTHAND_TIME =
    /^(\D*?)\s*(\d{1,2})(?:\s*[:.hH]\s*(\d{1,2})|(\d{2}))?(?:[:.](\d{2}))?\s*(\D*)$/;

/** An English day period as people type it: `a`, `p.m.`, `PM`. */
const ENGLISH_DAY_PERIOD = /^([ap])\.?\s*(?:m\.?)?$/i;

/** A clock time with one day period before or after it. */
const CLOCK_TIME = /^(?:(AM|PM)\s*)?(\d?\d)[:.](\d?\d)(?:[:.](\d?\d))?\s*(AM|PM)?$/;

/**
 * Reads a typed or locale-written time as a plain time, or `null`. 
 * It reads shorthand, digits of any script, the locale's own day periods on either side,
 * and times the locale decorates, such as `00:05 ч.`. With a day period the hour runs from 0 to 12.
 */
export function parsePlainTime(
    text: string,
    locale: DateLocale,
    withSeconds = false
): PlainTime | null {
    const trimmed = readableText(text).trim();
    if (!trimmed) return null;
    const normalized = withEnglishDayPeriods(expandShorthand(trimmed), locale.dayPeriods());
    // A time decorated with the locale's words reads once they are dropped, and one decorated
    // otherwise, such as `00:05 ч.` in English, once everything but the clock is dropped.
    const seconds =
        readClockTime(normalized) ??
        readClockTime(undecorated(normalized, timeWords(locale))) ??
        readClockTime(normalized.replace(/[^0-9:APM]/gi, ''));
    return seconds === null ? null : plainTimeFromSeconds(seconds, withSeconds);
}

/** Gets the words a locale writes around a time's numbers, such as `h`, `min` or `ч.`. */
function timeWords(locale: DateLocale): string[] {
    const code = locale.locale();
    return (['12h', '24h'] as const).flatMap(clock =>
        locale
            .formatToSegments('13:05:09', timeFormatOptions(clock, true, code))
            .filter(segment => segment.type === 'literal')
            .map(segment => segment.value.trim())
            .filter(word => /\p{L}/u.test(word))
    );
}

/** An English day period in any form: `AM`, `a.m.` or `a. m.`. */
const ANY_DAY_PERIOD = /(?:^|[^A-Z])([AP])\.?\s?M\.?(?![A-Z])/i;

/**
 * Rewrites a time the locale decorates with its own words, such as `14 h 30 min` or `00:05 ч.`,
 * as `14:30`, keeping its day period. Text without the locale's words is left alone.
 */
function undecorated(text: string, words: readonly string[]): string {
    let stripped = text;
    for (const word of [...words].sort((first, second) => second.length - first.length)) {
        stripped = stripped.split(word).join(' ');
    }
    const numbers = stripped.match(/\d+/g) ?? [];
    if (stripped === text || numbers.length < 2 || numbers.length > 3) return text;
    if (numbers.some(number => number.length > 2)) return text;
    const dayPeriod = ANY_DAY_PERIOD.exec(stripped)?.[1]?.toUpperCase();
    return `${numbers.join(':')}${dayPeriod ? ` ${dayPeriod}M` : ''}`;
}

/** Writes a shorthand time in full, `930p` as `9:30 PM`, and keeps other text. */
function expandShorthand(text: string): string {
    const match = SHORTHAND_TIME.exec(text);
    if (!match) return text;
    const [, before = '', hours = '', separatedMinutes, compactMinutes, seconds, after = ''] =
        match;
    const minutes = (separatedMinutes ?? compactMinutes ?? '00').padStart(2, '0');
    const dayPeriod = (word: string) => {
        const english = ENGLISH_DAY_PERIOD.exec(word.trim());
        return english ? `${english[1]?.toUpperCase()}M` : word.trim();
    };
    const clock = `${hours}:${minutes}${seconds ? `:${seconds}` : ''}`;
    return [dayPeriod(before), clock, dayPeriod(after)].filter(segment => segment !== '').join(' ');
}

/** Replaces the locale's day periods with `AM` and `PM`. */
function withEnglishDayPeriods(text: string, periods: DayPeriods): string {
    let result = text;
    for (const [word, english] of [
        [periods.pm, 'PM'],
        [periods.am, 'AM']
    ] as const) {
        if (!word || /^[ap]\.?m\.?$/i.test(word)) continue;
        result = result.split(word).join(` ${english} `);
    }
    return result.trim();
}

/** Gets the seconds since midnight of a clock time, or `null`. */
function readClockTime(text: string): number | null {
    const match = CLOCK_TIME.exec(text.toUpperCase());
    if (!match || (match[1] && match[5])) return null;
    const dayPeriod = match[1] ?? match[5];
    let hours = Number(match[2]);
    if (dayPeriod && hours > 12) return null;
    if (hours === 12) hours = dayPeriod === 'AM' ? 0 : 12;
    else if (dayPeriod === 'PM') hours += 12;
    return secondsOfDay(hours, Number(match[3]), Number(match[4] ?? 0));
}

/** Hours, minutes and seconds, any of them, in that order: `1h30m`, `90s`, `15 min`. */
const TIME_INTERVAL =
    /^(?:(\d+(?:\.\d+)?)\s*h)?\s*(?:(\d+(?:\.\d+)?)\s*m(?:in)?)?\s*(?:(\d+(?:\.\d+)?)\s*s)?$/i;

/**
 * Reads an interval in whole seconds from minutes or text such as `'1h30m'`, or `null` when it
 * is under half a second.
 * @docs-private
 */
export function parseTimeInterval(value: number | string | null | undefined): number | null {
    if (value == null) return null;
    if (typeof value === 'number') {
        const seconds = Math.round(value * 60);
        return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
    }
    const text = value.trim();
    if (/^\d+(?:\.\d+)?$/.test(text)) return parseTimeInterval(Number(text));
    const match = text ? TIME_INTERVAL.exec(text) : null;
    if (!match) return null;
    const [, hours, minutes, seconds] = match;
    const total = Math.round(
        Number(hours ?? 0) * 3600 + Number(minutes ?? 0) * 60 + Number(seconds ?? 0)
    );
    return Number.isFinite(total) && total > 0 ? total : null;
}

/** Function that says which times are allowed within the limits, such as times not booked. */
export type TimeFilter = (time: PlainTime) => boolean;

/** A time in a list of times. */
export interface TimeListItem {
    /** The time. */
    readonly value: PlainTime;
    /** Seconds since midnight, which keys the item and its ID. */
    readonly key: number;
    /** The time as the locale writes it. */
    readonly label: string;
    /** Whether the filter refused the time, which is listed disabled. */
    readonly disabled: boolean;
}

/** Options for `listTimes()`. */
export interface TimeListOptions {
    /** Interval between times, in minutes or as text such as `'15m'` or `'1h'`. */
    readonly interval: number | string;
    /** Times to list in place of every interval, such as opening hours. */
    readonly times?: readonly (PlainTime | Date)[] | null;
    /** Earliest time listed. */
    readonly min?: PlainTime | null;
    /** Latest time listed. */
    readonly max?: PlainTime | null;
    /** Function that says which listed times are allowed. */
    readonly filter?: TimeFilter | null;
    /** How each time is written, from `timeFormatOptions()`. */
    readonly format: Intl.DateTimeFormatOptions;
    /** Whether the values carry seconds. */
    readonly seconds: boolean;
    /** The locale the times are written in. */
    readonly locale: DateLocale;
}

/**
 * Lists every interval from midnight, or the given `times` sorted once each, within `min` and
 * `max`. Gives `null` for an interval that is no length.
 */
export function listTimes(options: TimeListOptions): TimeListItem[] | null {
    let keys: number[];
    if (options.times) {
        keys = [...new Set(options.times.map(time => plainTimeSeconds(toPlainTime(time, true))))]
            .filter((key): key is number => key !== null)
            .sort((first, second) => first - second);
    } else {
        const interval = parseTimeInterval(options.interval);
        if (interval === null) return null;
        keys = [];
        for (let key = 0; key < SECONDS_PER_DAY; key += interval) keys.push(key);
    }
    const earliest = plainTimeSeconds(options.min) ?? 0;
    const latest = plainTimeSeconds(options.max) ?? SECONDS_PER_DAY - 1;
    return keys
        .filter(key => key >= earliest && key <= latest)
        .map(key => {
            const value = plainTimeFromSeconds(key, options.seconds);
            return {
                value,
                key,
                label: options.locale.format(value, options.format),
                disabled: !!options.filter && !options.filter(value)
            };
        });
}
