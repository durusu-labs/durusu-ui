import { clamp } from '@durusu/base/utils';

/** A calendar day with no time or zone, as ISO 8601 writes it, `'2026-11-07'`. Sorts as text. */
export type PlainDate = string;

/** A time of day on a 24-hour clock with no day or zone, `'14:30'` or `'14:30:15'`. */
export type PlainTime = string;

/** A day and a time of day with no zone, `'2026-11-07T14:30'`. */
export type PlainDateTime = string;

/** The year, month and day of a plain date. */
export interface DateFields {
    /** Year, from 0 to 9999. */
    readonly year: number;
    /** Month, from 1 for January to 12 for December. */
    readonly month: number;
    /** Day of the month, from 1. */
    readonly day: number;
}

const PLAIN_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const PLAIN_TIME = /^(\d{2}):(\d{2})(?::(\d{2}))?$/;
// A fraction of a second follows seconds only.
const PLAIN_DATE_TIME = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}(?::\d{2})?)(?:(?<=:\d{2}:\d{2})\.\d+)?$/;

/** A date-time with a zone, `Z` or an offset, which is an instant read in the page's zone. */
const ZONED_DATE_TIME =
    /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}(?::\d{2})?)(?:(?<=:\d{2}:\d{2})\.(\d+))?(?:(Z)|([+-])(\d{2}):?(\d{2}))$/i;

/** The first and last days a plain date can hold. */
const FIRST_DAY = { year: 0, month: 1, day: 1 } as const;
const LAST_DAY = { year: 9999, month: 12, day: 31 } as const;

/** @docs-private */
export const SECONDS_PER_DAY = 86_400;

/**
 * Writes a number with leading zeros, two digits unless asked for more.
 * @docs-private
 */
export function pad(value: number, length = 2): string {
    return String(value).padStart(length, '0');
}

/**
 * Gets the seconds since midnight of a clock time, or `null` when a field is out of range.
 * @docs-private
 */
export function secondsOfDay(hours: number, minutes: number, seconds = 0): number | null {
    if (hours > 23 || minutes > 59 || seconds > 59) return null;
    return hours * 3600 + minutes * 60 + seconds;
}

/** Gets a UTC `Date` at a wall-clock time, keeping years 0 to 99 out of the 1900s. */
function utcDate(year: number, monthIndex: number, day: number, seconds = 0): Date {
    const date = new Date(0);
    date.setUTCFullYear(year, monthIndex, day);
    date.setUTCSeconds(seconds);
    return date;
}

/** Gets the number of days in a month, from 1 for January. */
export function daysInMonth(year: number, month: number): number {
    // Day 0 of the next month is this month's last.
    return utcDate(year, month, 0).getUTCDate();
}

/** Gets the year, month and day of a plain date, or `null` for anything else. */
export function dateFields(value: unknown): DateFields | null {
    if (typeof value !== 'string') return null;
    const match = PLAIN_DATE.exec(value);
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
    return { year, month, day };
}

/** Whether a value is a plain date of a day its month has. */
export function isPlainDate(value: unknown): value is PlainDate {
    return dateFields(value) !== null;
}

/** Whether a value is a plain time. */
export function isPlainTime(value: unknown): value is PlainTime {
    return plainTimeSeconds(value) !== null;
}

/** Whether a value is a plain date-time. */
export function isPlainDateTime(value: unknown): value is PlainDateTime {
    return splitPlainDateTime(value) !== null;
}

/**
 * Gets a plain date from a year, a month from 1 and a day.
 * Fractions are dropped, the year is held between 0 and 9999,
 * month between 1 and 12 and the day to the month.
 */
export function plainDate(year: number, month: number, day: number): PlainDate {
    const wholeYear = clamp(Math.trunc(year) || 0, FIRST_DAY.year, LAST_DAY.year);
    const wholeMonth = clamp(Math.trunc(month) || 1, 1, 12);
    const lastDay = daysInMonth(wholeYear, wholeMonth);
    const wholeDay = clamp(Math.trunc(day) || 1, 1, lastDay);
    return `${pad(wholeYear, 4)}-${pad(wholeMonth)}-${pad(wholeDay)}`;
}

/** Gets today's plain date in the page's time zone. */
export function todayPlainDate(): PlainDate {
    return dateToPlainDate(new Date()) ?? plainDate(1970, 1, 1);
}

/** Gets the day of a `Date` in the page's time zone, or `null` outside the years 0 to 9999. */
function dateToPlainDate(date: Date): PlainDate | null {
    const year = date.getFullYear();
    if (!(year >= FIRST_DAY.year && year <= LAST_DAY.year)) return null;
    return plainDate(year, date.getMonth() + 1, date.getDate());
}

/**
 * Gets the instant a zoned date-time names, or `null`.
 * It is worked out here rather than by `Date` parsing, which browsers differ on for
 * offsets without a colon and impossible days.
 */
function zonedInstant(text: string): Date | null {
    const match = ZONED_DATE_TIME.exec(text);
    if (!match) return null;
    const [
        ,
        day = '',
        time = '',
        fraction = '',
        utc,
        sign,
        offsetHours = '0',
        offsetMinutes = '0'
    ] = match;
    const fields = dateFields(day);
    const seconds = plainTimeSeconds(time);
    const hours = Number(offsetHours);
    const minutes = Number(offsetMinutes);
    if (!fields || seconds === null || hours > 23 || minutes > 59) return null;
    const offset = utc ? 0 : (sign === '-' ? -1 : 1) * (hours * 60 + minutes) * 60_000;
    const milliseconds = Number(fraction.padEnd(3, '0').slice(0, 3));
    const wallClock = utcDate(fields.year, fields.month - 1, fields.day, seconds).getTime();
    return new Date(wallClock + milliseconds - offset);
}

/**
 * Gets the day of a date-like value, or `null`.
 * A `Date` or zoned date-time is read in the page's time zone,
 * so a late evening never moves to the next UTC day.
 */
export function toPlainDate(value: unknown): PlainDate | null {
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : dateToPlainDate(value);
    if (typeof value !== 'string') return null;
    const text = value.trim();
    if (isPlainDate(text)) return text;
    const split = splitPlainDateTime(text);
    if (split) return split.date;
    const instant = zonedInstant(text);
    return instant ? toPlainDate(instant) : null;
}

/** Gets the seconds since midnight of a plain time, or `null` for anything else. */
export function plainTimeSeconds(value: unknown): number | null {
    if (typeof value !== 'string') return null;
    const match = PLAIN_TIME.exec(value);
    if (!match) return null;
    return secondsOfDay(Number(match[1]), Number(match[2]), Number(match[3] ?? 0));
}

/** Gets a plain time from seconds since midnight, writing seconds when asked or nonzero. */
export function plainTimeFromSeconds(total: number, withSeconds = false): PlainTime {
    const time = ((Math.floor(total) % SECONDS_PER_DAY) + SECONDS_PER_DAY) % SECONDS_PER_DAY;
    const seconds = time % 60;
    const hours = Math.floor(time / 3600);
    const minutes = Math.floor((time % 3600) / 60);
    const hoursAndMinutes = `${pad(hours)}:${pad(minutes)}`;
    return withSeconds || seconds ? `${hoursAndMinutes}:${pad(seconds)}` : hoursAndMinutes;
}

/**
 * Gets the time of day of a time-like value, or `null`. A one-digit hour is padded,
 * a date-time gives its time, and a `Date` or zoned date-time is read in the page's time zone.
 */
export function toPlainTime(value: unknown, withSeconds = false): PlainTime | null {
    if (value instanceof Date) {
        if (Number.isNaN(value.getTime())) return null;
        const seconds = secondsOfDay(value.getHours(), value.getMinutes(), value.getSeconds()) ?? 0;
        return plainTimeFromSeconds(seconds, withSeconds);
    }
    if (typeof value !== 'string') return null;
    const text = value.trim();
    const seconds = plainTimeSeconds(/^\d:/.test(text) ? `0${text}` : text);
    if (seconds !== null) return plainTimeFromSeconds(seconds, withSeconds);
    const split = splitPlainDateTime(text);
    if (split) return toPlainTime(split.time, withSeconds);
    const instant = zonedInstant(text);
    return instant ? toPlainTime(instant, withSeconds) : null;
}

/** Joins a plain date and a plain time into a plain date-time. */
export function plainDateTime(date: PlainDate, time: PlainTime): PlainDateTime {
    return `${date}T${time}`;
}

/** Splits a plain date-time into its date and time, or gives `null` for anything else. */
export function splitPlainDateTime(value: unknown): { date: PlainDate; time: PlainTime } | null {
    if (typeof value !== 'string') return null;
    const match = PLAIN_DATE_TIME.exec(value);
    const date = match?.[1];
    const time = match?.[2];
    return date && time && isPlainDate(date) && isPlainTime(time) ? { date, time } : null;
}

/**
 * Gets the day and time of a date-time-like value, or `null`.
 * Fractions of a second are dropped, a `Date` or zoned value is read in the page's
 * time zone, and a plain date is taken at midnight.
 */
export function toPlainDateTime(value: unknown, withSeconds = false): PlainDateTime | null {
    const text = typeof value === 'string' ? value.trim() : value;
    const date = text instanceof Date ? text : typeof text === 'string' ? zonedInstant(text) : null;
    if (date) {
        const day = toPlainDate(date);
        const time = toPlainTime(date, withSeconds);
        return day && time ? plainDateTime(day, time) : null;
    }
    const split = splitPlainDateTime(text);
    if (split) return plainDateTime(split.date, toPlainTime(split.time, withSeconds) ?? split.time);
    const day = toPlainDate(text);
    return day ? plainDateTime(day, plainTimeFromSeconds(0, withSeconds)) : null;
}

/** Compares two plain dates, giving a negative number, zero or a positive number. */
export function comparePlainDates(first: PlainDate, second: PlainDate): number {
    return first < second ? -1 : first > second ? 1 : 0;
}

/** Holds a plain date between two others. A limit that is `null` holds nothing. */
export function clampPlainDate(
    value: PlainDate,
    min: PlainDate | null,
    max: PlainDate | null
): PlainDate {
    if (min !== null && value < min) return min;
    if (max !== null && value > max) return max;
    return value;
}

/** Compares two plain times by seconds, so `'09:30'` equals `'09:30:00'`. */
export function comparePlainTimes(first: PlainTime, second: PlainTime): number {
    return (plainTimeSeconds(first) ?? 0) - (plainTimeSeconds(second) ?? 0);
}

/** The first or last plain date, for a count that goes past either. */
function heldDay(pastLastDay: boolean): PlainDate {
    const { year, month, day } = pastLastDay ? LAST_DAY : FIRST_DAY;
    return plainDate(year, month, day);
}

/**
 * Gets the plain date some days later, or earlier for a negative count.
 * Fractions of a day are dropped, a count that is not finite changes nothing,
 * and the result stays within years 0 to 9999.
 */
export function addPlainDays(value: PlainDate, days: number): PlainDate {
    const fields = dateFields(value);
    if (!fields || !Number.isFinite(days)) return value;
    const date = utcDate(fields.year, fields.month - 1, fields.day + Math.trunc(days));
    const year = date.getUTCFullYear();
    if (Number.isNaN(year) || year < FIRST_DAY.year || year > LAST_DAY.year)
        return heldDay(days > 0);
    return plainDate(year, date.getUTCMonth() + 1, date.getUTCDate());
}

/**
 * Gets the plain date some months later or earlier, held to the shorter month's last day.
 * Fractions are dropped, a count that is not finite changes nothing,
 * and the result stays within years 0 to 9999.
 */
export function addPlainMonths(value: PlainDate, months: number): PlainDate {
    const fields = dateFields(value);
    if (!fields || !Number.isFinite(months)) return value;
    const monthIndex = fields.year * 12 + (fields.month - 1) + Math.trunc(months);
    const year = Math.floor(monthIndex / 12);
    if (year < FIRST_DAY.year || year > LAST_DAY.year) return heldDay(months > 0);
    return plainDate(year, (((monthIndex % 12) + 12) % 12) + 1, fields.day);
}

/** Gets the plain date some years later or earlier. 29 February becomes 28 February. */
export function addPlainYears(value: PlainDate, years: number): PlainDate {
    return addPlainMonths(value, years * 12);
}

/** Gets the day of the week of a plain date, from 0 for Sunday to 6 for Saturday. */
export function plainDayOfWeek(value: PlainDate): number {
    const fields = dateFields(value);
    return fields ? utcDate(fields.year, fields.month - 1, fields.day).getUTCDay() : 0;
}

/** Gets a day's place in a week that starts on a given day, from 0. */
export function plainWeekColumn(value: PlainDate, firstDayOfWeek: number): number {
    return (plainDayOfWeek(value) - firstDayOfWeek + 7) % 7;
}

/**
 * Gets the plain dates from some days before a day to some days after it, in order. Those before
 * year 0 or after year 9999 are `null`, so that a grid of days leaves them blank.
 */
export function plainDaysAround(
    value: PlainDate,
    before: number,
    after: number
): (PlainDate | null)[] {
    return Array.from({ length: before + after + 1 }, (_, index) => {
        const days = index - before;
        const day = addPlainDays(value, days);
        // A day held to the first or last one does not lead back.
        return addPlainDays(day, -days) === value ? day : null;
    });
}

/**
 * Gets the wall-clock time of a plain value as a UTC `Date`, or `null`, so `Intl` with
 * `timeZone: 'UTC'` writes it back exactly.
 * A plain time is placed on a day with no clock change.
 * @docs-private
 */
export function plainToUtc(value: PlainDate | PlainTime | PlainDateTime): Date | null {
    const split = splitPlainDateTime(value);
    const fields = dateFields(split ? split.date : value);
    const seconds = plainTimeSeconds(split ? split.time : value);
    if (fields)
        return utcDate(fields.year, fields.month - 1, fields.day, split ? (seconds ?? 0) : 0);
    return seconds === null ? null : utcDate(2017, 0, 2, seconds);
}
