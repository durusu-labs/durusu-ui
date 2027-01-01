import { computed, inject, LOCALE_ID, Service, signal, Signal } from '@angular/core';
import { clamp, devWarning } from '@durusu/base/utils';
import {
    addPlainDays,
    addPlainMonths,
    addPlainYears,
    daysInMonth,
    pad,
    plainDate,
    PlainDate,
    dateFields,
    PlainDateTime,
    PlainTime,
    plainToUtc,
    todayPlainDate
} from './plain';
import { asciiDigits } from './locale-text';

/** Possible lengths of a month's or weekday's name. */
export type DateNameStyle = 'long' | 'short' | 'narrow';

/** A locale's words for morning and afternoon on a 12-hour clock. */
export interface DayPeriods {
    /** The morning's word, such as `'AM'` or `'오전'`. */
    readonly am: string;
    /** The afternoon's word, such as `'PM'` or `'오후'`. */
    readonly pm: string;
}

/** Most formatters cached at once across locales and options. */
const MAX_CACHED_FORMATTERS = 64;

/** Most days whose calendar fields are kept at once. */
const MAX_CACHED_DAYS = 4096;

/**
 * Calendars whose months and days are the Gregorian ones,
 * which count only the years otherwise, as the Buddhist era does.
 */
const GREGORIAN_MONTH_CALENDARS = new Set(['gregory', 'iso8601', 'buddhist', 'japanese', 'roc']);

/** The options a day's calendar fields are read with: numbers in ASCII digits. */
const CALENDAR_FIELDS: Intl.DateTimeFormatOptions = {
    era: 'short',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    numberingSystem: 'latn'
};

/**
 * The first day searched for a year of the locale's calendar. Before it,
 * the Persian and Hijri calendars count years back in another era.
 */
const FIRST_SEARCHED_DAY = '0700-01-01';

/** The last plain date. */
const LAST_PLAIN_DAY = '9999-12-31';

/** Days after a year's first day that always fall in the next year, in any calendar. */
const INTO_NEXT_YEAR = 400;

/** Most months a calendar year has. */
const MAX_MONTHS_PER_YEAR = 13;

/** A day in the locale's calendar: its year, era and the day of its month. */
interface CalendarFields {
    /** The year, or the Gregorian year a Chinese year starts in. */
    readonly year: number;
    /** The era with the year, which tells years apart where an era counts them again. */
    readonly yearKey: string;
    /** The day of the month, from 1. */
    readonly day: number;
}

/** The locale used when the one asked for is no valid language tag. */
const FALLBACK_LOCALE = 'en-US';

/**
 * Regions whose week starts on a day other than Monday, from the Unicode CLDR week data, for
 * browsers whose `Intl.Locale` has no week info. Days count from 0 for Sunday.
 */
const FIRST_DAY_BY_REGION: Readonly<Record<string, number>> = {
    ...Object.fromEntries(
        (
            'AG AS BD BR BS BT BW BZ CA CO DM DO ET GT GU HK HN ID IL IN JM JP KE KH KR LA MH MM ' +
            'MO MT MX MZ NI NP PA PE PH PK PR PY SA SG SV TH TT TW UM US VE VI WS YE ZA ZW'
        )
            .split(' ')
            .map(region => [region, 0])
    ),
    ...Object.fromEntries(
        'AE AF BH DJ DZ EG IQ IR JO KW LY OM QA SD SY'.split(' ').map(region => [region, 6])
    ),
    MV: 5
};

/** The `fw` keyword's days, which a tag such as `en-GB-u-fw-sun` sets the week's first day with. */
const WEEKDAY_KEYWORDS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

/** Gets a locale as a valid language tag, or the fallback with a warning. */
function validLocale(locale: string): string {
    try {
        return Intl.getCanonicalLocales(locale)[0] ?? FALLBACK_LOCALE;
    } catch {
        devWarning(`[DateLocale] "${locale}" is no language tag, so ${FALLBACK_LOCALE} is used.`);
        return FALLBACK_LOCALE;
    }
}

/**
 * Service that writes plain dates and times in the app's locale and gives the locale's names and week.
 * Values are written as UTC wall-clock times, so no zone or clock change moves them.
 */
@Service()
export class DateLocale {
    private readonly _locale = signal(validLocale(inject(LOCALE_ID)));
    private readonly _formatters = new Map<string, Intl.DateTimeFormat>();
    private readonly _days = new Map<string, CalendarFields>();
    private readonly _calendar = computed(() => this._formatter({}).resolvedOptions().calendar);

    /** The locale dates are written in. Reading it in a reactive context follows changes. */
    readonly locale: Signal<string> = this._locale.asReadonly();

    /**
     * Changes the locale dates are written in. Defaults to the app's `LOCALE_ID`.
     * A locale that is no language tag is replaced by `en-US`, with a warning in development.
     */
    setLocale(locale: string): void {
        this._locale.set(validLocale(locale));
    }

    /** Writes a plain value with `Intl.DateTimeFormat` options, or `''` for anything else. */
    format(
        value: PlainDate | PlainTime | PlainDateTime,
        options: Intl.DateTimeFormatOptions
    ): string {
        const date = plainToUtc(value);
        return date ? this._formatter(options).format(date) : '';
    }

    /**
     * Writes a plain value in segments, as `Intl.DateTimeFormat.formatToParts()` does,
     * or `[]`.
     */
    formatToSegments(
        value: PlainDate | PlainTime | PlainDateTime,
        options: Intl.DateTimeFormatOptions
    ): Intl.DateTimeFormatPart[] {
        const date = plainToUtc(value);
        return date ? this._formatter(options).formatToParts(date) : [];
    }

    /** Gets the calendar the locale writes dates in, such as `'gregory'` or `'buddhist'`. */
    calendar(): string {
        return this._calendar();
    }

    /**
     * Gets the names of the months of the locale's calendar, its first month first:
     * January to December, or Farvardin to Esfand in the Persian calendar.
     * A calendar with a leap month gives the months of a leap year,
     * so the Hebrew calendar gives 13.
     */
    monthNames(style: DateNameStyle): string[] {
        const formatter = this._formatter({ month: style });
        if (this.hasGregorianMonths()) {
            return Array.from({ length: 12 }, (_, month) =>
                formatter.format(Date.UTC(2017, month, 1))
            );
        }
        // A year of each kind, with and without a leap month, and the longer one's names.
        const years = ['2017-07-01', '2019-07-01'].map(day => this.monthsOfYear(day));
        const longest = years.reduce((first, second) =>
            second.length > first.length ? second : first
        );
        return longest.map(start => this.format(start, { month: style }));
    }

    /** Gets the names of the weekdays, Sunday first. */
    weekdayNames(style: DateNameStyle): string[] {
        const formatter = this._formatter({ weekday: style });
        // 1 January 2017 was a Sunday.
        return Array.from({ length: 7 }, (_, day) => formatter.format(Date.UTC(2017, 0, day + 1)));
    }

    /**
     * Gets the first day of the locale's week from 0 for Sunday.
     * Browsers without week info use the CLDR's first day for the locale's region,
     * and a `-u-fw-` keyword wins.
     */
    firstDayOfWeek(): number {
        const locale = new Intl.Locale(this._locale()) as Intl.Locale & {
            getWeekInfo?: () => { firstDay: number };
            weekInfo?: { firstDay: number };
        };
        // `Intl` counts from 1 for Monday to 7 for Sunday.
        const firstDay = (locale.getWeekInfo?.() ?? locale.weekInfo)?.firstDay;
        if (firstDay !== undefined) return firstDay % 7;
        const keyword = /-u(?:-\w+)*?-fw-(\w{3})/i.exec(this._locale())?.[1]?.toLowerCase() ?? '';
        if (WEEKDAY_KEYWORDS.includes(keyword)) return WEEKDAY_KEYWORDS.indexOf(keyword);
        const region = locale.maximize().region ?? '';
        return FIRST_DAY_BY_REGION[region] ?? 1;
    }

    /**
     * Whether the locale's calendar has the Gregorian months and days, as the Gregorian,
     * Buddhist, Japanese and Minguo calendars do. The Persian, Hijri,
     * Hebrew and Chinese calendars do not.
     */
    hasGregorianMonths(): boolean {
        return GREGORIAN_MONTH_CALENDARS.has(this.calendar());
    }

    /** Gets the day of a day's month in the locale's calendar, from 1. */
    dayOfMonth(day: PlainDate): number {
        if (this.hasGregorianMonths()) return dateFields(day)?.day ?? 1;
        return this._calendarFields(day).day;
    }

    /** Writes the day of a day's month in the locale's calendar and digits, such as `۱۶`. */
    dayLabel(day: PlainDate): string {
        const segments = this.formatToSegments(day, { day: 'numeric' });
        return (
            segments.find(segment => segment.type === 'day')?.value ?? String(this.dayOfMonth(day))
        );
    }

    /**
     * Gets the year of a day as the locale's calendar counts it, such as 1405 in the Persian
     * calendar or 2569 in the Buddhist one. A Chinese year is the Gregorian year it starts in.
     */
    calendarYear(day: PlainDate): number {
        if (this.hasGregorianMonths()) return (dateFields(day)?.year ?? 0) + this._yearOffset();
        return this._calendarFields(day).year;
    }

    /** Gets the first day of a day's month in the locale's calendar. */
    startOfMonth(day: PlainDate): PlainDate {
        if (this.hasGregorianMonths()) {
            const fields = dateFields(day);
            return fields ? plainDate(fields.year, fields.month, 1) : day;
        }
        return addPlainDays(day, 1 - this.dayOfMonth(day));
    }

    /** Gets the last day of a day's month in the locale's calendar. */
    endOfMonth(day: PlainDate): PlainDate {
        const start = this.startOfMonth(day);
        return addPlainDays(start, this._monthLength(start) - 1);
    }

    /** Gets a day of a day's month by its number, held to the days that month has. */
    dayInMonth(day: PlainDate, dayOfMonth: number): PlainDate {
        const start = this.startOfMonth(day);
        // The month that holds the first plain date starts later than its first day.
        const offset = dayOfMonth - this.dayOfMonth(start);
        return addPlainDays(start, clamp(offset, 0, this._monthLength(start) - 1));
    }

    /** Gets the first day of a day's year in the locale's calendar, such as 1 Farvardin. */
    startOfYear(day: PlainDate): PlainDate {
        if (this.hasGregorianMonths()) return plainDate(dateFields(day)?.year ?? 0, 1, 1);
        const year = this._calendarFields(day).yearKey;
        let start = this.startOfMonth(day);
        for (let month = 0; month < MAX_MONTHS_PER_YEAR; month++) {
            const previous = this.startOfMonth(addPlainDays(start, -1));
            if (previous === start || this._calendarFields(previous).yearKey !== year) break;
            start = previous;
        }
        return start;
    }

    /** Gets the last day of a day's year in the locale's calendar, such as 29 or 30 Esfand. */
    endOfYear(day: PlainDate): PlainDate {
        const months = this.monthsOfYear(day);
        return this.endOfMonth(months[months.length - 1] ?? day);
    }

    /** Gets the first day of each month of a day's year in the locale's calendar: 12 or 13. */
    monthsOfYear(day: PlainDate): PlainDate[] {
        const first = this.startOfYear(day);
        if (this.hasGregorianMonths()) {
            return Array.from({ length: 12 }, (_, month) => addPlainMonths(first, month));
        }
        const year = this._calendarFields(first).yearKey;
        const months = [first];
        for (let month = 1; month < MAX_MONTHS_PER_YEAR; month++) {
            const last = months[months.length - 1] ?? first;
            const next = this._nextMonth(last);
            if (next === last || this._calendarFields(next).yearKey !== year) break;
            months.push(next);
        }
        return months;
    }

    /**
     * Gets the day some months later, or earlier for a negative count,
     * in the locale's calendar, held to the shorter month's last day.
     * Fractions are dropped and a count that is not finite changes nothing.
     */
    addMonths(day: PlainDate, count: number): PlainDate {
        if (this.hasGregorianMonths()) return addPlainMonths(day, count);
        if (!dateFields(day) || !Number.isFinite(count)) return day;
        const dayOfMonth = this.dayOfMonth(day);
        let start = this.startOfMonth(day);
        for (let step = 0; step < Math.abs(Math.trunc(count)); step++) {
            const next =
                count > 0 ? this._nextMonth(start) : this.startOfMonth(addPlainDays(start, -1));
            if (next === start) break;
            start = next;
        }
        return this.dayInMonth(start, dayOfMonth);
    }

    /**
     * Gets the day some years later, or earlier, in the locale's calendar:
     * the same month, as its name finds it, and day, held to the month's last day.
     * Fractions are dropped and a count that is not finite changes nothing.
     */
    addYears(day: PlainDate, count: number): PlainDate {
        if (this.hasGregorianMonths()) return addPlainYears(day, count);
        if (!dateFields(day) || !Number.isFinite(count)) return day;
        const yearStart = this.startOfYear(day);
        let start = yearStart;
        for (let step = 0; step < Math.abs(Math.trunc(count)); step++) {
            const next = this.startOfYear(
                count > 0 ? addPlainDays(start, INTO_NEXT_YEAR) : addPlainDays(start, -1)
            );
            if (next === start) break;
            start = next;
        }
        if (day === yearStart) return start;
        const months = this.monthsOfYear(day);
        const month = this.startOfMonth(day);
        const name = this.format(month, { month: 'long' });
        const targets = this.monthsOfYear(start);
        const target =
            targets.find(each => this.format(each, { month: 'long' }) === name) ??
            targets[Math.min(months.indexOf(month), targets.length - 1)] ??
            start;
        return this.dayInMonth(target, this.dayOfMonth(day));
    }

    /** Whether two days are in the same month of the locale's calendar. */
    sameMonth(first: PlainDate, second: PlainDate): boolean {
        return this.startOfMonth(first) === this.startOfMonth(second);
    }

    /** Whether two days are in the same year of the locale's calendar. */
    sameYear(first: PlainDate, second: PlainDate): boolean {
        if (this.hasGregorianMonths()) return first.slice(0, 4) === second.slice(0, 4);
        return this._calendarFields(first).yearKey === this._calendarFields(second).yearKey;
    }

    /**
     * Gets the plain date of a year, a month from 1 and a day in the locale's calendar,
     * such as 1405, 8 and 16 in the Persian calendar, or `null` when the calendar has no such day.
     */
    fromCalendar(year: number, month: number, day: number): PlainDate | null {
        if (![year, month, day].every(Number.isInteger) || month < 1 || day < 1) return null;
        if (this.hasGregorianMonths()) {
            const gregorianYear = year - this._yearOffset();
            const text = `${pad(gregorianYear, 4)}-${pad(month)}-${pad(day)}`;
            return gregorianYear >= 0 && gregorianYear <= 9999 && dateFields(text) ? text : null;
        }
        const yearStart = this._firstDayOfYear(year);
        if (yearStart === null) return null;
        const start = this.monthsOfYear(yearStart)[month - 1];
        if (start === undefined || day > this._monthLength(start)) return null;
        return addPlainDays(start, day - 1);
    }

    /** Gets the locale's words for morning and afternoon. */
    dayPeriods(): DayPeriods {
        const formatter = this._formatter({ hour: 'numeric', hour12: true });
        const periodAt = (hour: number) =>
            formatter
                .formatToParts(Date.UTC(2017, 0, 1, hour))
                .find(segment => segment.type === 'dayPeriod')
                ?.value.trim() ?? '';
        return { am: periodAt(9), pm: periodAt(21) };
    }

    /** Gets a day's year, era and day of the month in the locale's calendar, cached. */
    private _calendarFields(day: PlainDate): CalendarFields {
        const key = `${this._locale()}|${day}`;
        let fields = this._days.get(key);
        if (!fields) {
            const written = this.formatToSegments(day, CALENDAR_FIELDS);
            const valueOf = (type: string) =>
                written.find(segment => segment.type === type)?.value ?? '';
            const yearText = asciiDigits(valueOf('relatedYear') || valueOf('year'));
            fields = {
                year: Number(yearText.replace(/\D/g, '')) || 0,
                yearKey: `${valueOf('era')}|${yearText}`,
                day: Number(asciiDigits(valueOf('day')).replace(/\D/g, '')) || 1
            };
            if (this._days.size >= MAX_CACHED_DAYS) this._days.clear();
            this._days.set(key, fields);
        }
        return fields;
    }

    /**
     * Gets what a calendar with the Gregorian months counts its years ahead of the Gregorian
     * year, such as 543 in the Buddhist era. The Japanese calendar starts again with each era,
     * so its years are the Gregorian ones.
     */
    private _yearOffset(): number {
        const calendar = this.calendar();
        if (['gregory', 'iso8601', 'japanese'].includes(calendar)) return 0;
        const today = todayPlainDate();
        return this._calendarFields(today).year - (dateFields(today)?.year ?? 0);
    }

    /** Gets the first day of the month after one, or of the last month there is. */
    private _nextMonth(start: PlainDate): PlainDate {
        return this.startOfMonth(addPlainDays(start, this._monthLength(start)));
    }

    /** Gets the number of days of a month of the locale's calendar from its first day on. */
    private _monthLength(start: PlainDate): number {
        if (this.hasGregorianMonths()) {
            const fields = dateFields(start);
            return fields ? daysInMonth(fields.year, fields.month) : 31;
        }
        // Most months have 28 days or more. A shorter one, such as the Ethiopian Pagume, has
        // ended by the 28th day, which is then a day of the next month.
        const first = this.dayOfMonth(start);
        let length = 29 - first;
        const day28 = addPlainDays(start, length - 1);
        const fourWeeks = this.dayOfMonth(day28);
        // The last month there is ends with the plain dates.
        if (day28 === LAST_PLAIN_DAY) return fourWeeks - first + 1;
        if (fourWeeks !== 28) return Math.max(1, length - fourWeeks);
        while (length < 32 && this.dayOfMonth(addPlainDays(start, length)) === first + length)
            length++;
        return length;
    }

    /** Finds the first day of a year of the locale's calendar, or `null` past the plain dates. */
    private _firstDayOfYear(year: number): PlainDate | null {
        const first = plainToUtc(FIRST_SEARCHED_DAY)?.getTime() ?? 0;
        const last = plainToUtc(LAST_PLAIN_DAY)?.getTime() ?? 0;
        let low = 0;
        let high = Math.round((last - first) / 86_400_000);
        // The years only grow from the first day searched on,
        // so the first day of a year is found by halving.
        while (low < high) {
            const middle = Math.floor((low + high) / 2);
            if (this.calendarYear(addPlainDays(FIRST_SEARCHED_DAY, middle)) < year)
                low = middle + 1;
            else high = middle;
        }
        const day = addPlainDays(FIRST_SEARCHED_DAY, low);
        return this.calendarYear(day) === year ? day : null;
    }

    /** Gets a cached formatter for the locale and options, since creating one is costly. */
    private _formatter(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
        const locale = this._locale();
        const key = `${locale}|${JSON.stringify(options)}`;
        let formatter = this._formatters.get(key);
        if (!formatter) {
            if (this._formatters.size >= MAX_CACHED_FORMATTERS) this._formatters.clear();
            formatter = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' });
            this._formatters.set(key, formatter);
        }
        return formatter;
    }
}
