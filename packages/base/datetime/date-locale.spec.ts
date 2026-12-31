// @vitest-environment jsdom
import { computed } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { seededRandom } from '@durusu/base/testing';
import { DateLocale } from './date-locale';
import { asciiDigits } from './locale-text';
import { addPlainDays, PlainDate } from './plain';

const NativeFormat = Intl.DateTimeFormat;
let made = 0;

/** A formatter that counts how many are made, since making them is what costs. */
class CountingFormat extends NativeFormat {
    constructor(...args: ConstructorParameters<typeof Intl.DateTimeFormat>) {
        super(...args);
        made++;
    }
}

let locale: DateLocale;

beforeEach(() => {
    TestBed.configureTestingModule({});
    locale = TestBed.inject(DateLocale);
    locale.setLocale('en-US');
    Intl.DateTimeFormat = CountingFormat as typeof Intl.DateTimeFormat;
    made = 0;
});

afterEach(() => {
    Intl.DateTimeFormat = NativeFormat;
});

describe('writing', () => {
    it('writes plain dates, times and date-times as the locale does', () => {
        expect(locale.format('2025-07-04', { dateStyle: 'medium' })).toBe('Jul 4, 2025');
        expect(locale.format('21:05', { hour: 'numeric', minute: '2-digit' })).toBe('9:05 PM');
        expect(locale.format('2025-07-04T21:05', { timeStyle: 'short', dateStyle: 'short' })).toBe(
            '7/4/25, 9:05 PM'
        );
        expect(locale.format('0050-06-01', { year: 'numeric' })).toBe('50');
    });

    it('writes nothing for a value that is none', () => {
        expect(locale.format('2025-02-30', { dateStyle: 'short' })).toBe('');
        expect(locale.format('soon', { dateStyle: 'short' })).toBe('');
    });

    it('gives the names of the months and the weekdays', () => {
        expect(locale.monthNames('short')[6]).toBe('Jul');
        expect(locale.weekdayNames('long')[0]).toBe('Sunday');
        locale.setLocale('fr-FR');
        expect(locale.monthNames('long')[0]).toBe('janvier');
    });

    it('gives the first day of the week, and the day periods', () => {
        expect(locale.firstDayOfWeek()).toBe(0);
        locale.setLocale('en-GB');
        expect(locale.firstDayOfWeek()).toBe(1);
        locale.setLocale('ko-KR');
        expect(locale.dayPeriods()).toEqual({ am: '오전', pm: '오후' });
    });
});

describe('formatters', () => {
    it('are made once for each locale and options, not at each call', () => {
        for (let day = 1; day <= 28; day++) {
            locale.format(`2025-07-${String(day).padStart(2, '0')}`, { dateStyle: 'full' });
        }
        locale.monthNames('short');
        locale.monthNames('short');
        // One for the dates, one for the names and one that tells the calendar.
        expect(made).toBe(3);
    });

    it('are made anew for a new locale, and kept for the old one', () => {
        locale.format('2025-07-04', { dateStyle: 'medium' });
        locale.setLocale('fr-FR');
        expect(locale.format('2025-07-04', { dateStyle: 'medium' })).toBe('4 juil. 2025');
        locale.setLocale('en-US');
        locale.format('2025-07-04', { dateStyle: 'medium' });
        expect(made).toBe(2);
    });

    it('are kept to a bounded number', () => {
        // Options built anew at each call each make a key.
        // `Intl` ignores the made-up field.
        for (let count = 0; count < 200; count++) {
            locale.format('2025-07-04', { day: 'numeric', count } as Intl.DateTimeFormatOptions);
        }
        const cache = (locale as unknown as { _formatters: Map<string, unknown> })._formatters;
        expect(cache.size).toBeLessThanOrEqual(64);
    });
});

it('a signal that writes text follows the locale', () => {
    const label = computed(() => locale.format('2025-07-04', { month: 'long' }));
    expect(label()).toBe('July');
    locale.setLocale('fr-FR');
    expect(label()).toBe('juillet');
});

// Checks the locale's calendar arithmetic of `DateLocale` against `Intl` itself, day by day,
// in calendars whose months are not the Gregorian ones: Persian, Hijri, Hebrew, Chinese,
// Ethiopian and Indian, and in the Buddhist and Gregorian calendars, which share the Gregorian months.

vi.setConfig({ testTimeout: 60_000 });

const LOCALES = [
    'fa-IR',
    'ar-SA-u-ca-islamic-umalqura',
    'ar-u-ca-islamic-civil',
    'he-IL-u-ca-hebrew',
    'zh-CN-u-ca-chinese',
    'am-ET-u-ca-ethiopic',
    'hi-IN-u-ca-indian',
    'th-TH',
    'en-US'
];

/** The model: what `Intl` itself writes for a day's month and day, read directly. */
function intlModel(locale: string) {
    const monthFormat = new Intl.DateTimeFormat(locale, {
        timeZone: 'UTC',
        era: 'short',
        year: 'numeric',
        month: 'long'
    });
    const dayFormat = new Intl.DateTimeFormat(locale, {
        timeZone: 'UTC',
        day: 'numeric',
        numberingSystem: 'latn'
    });
    const utc = (day: PlainDate) => new Date(`${day}T00:00Z`);
    return {
        month: (day: PlainDate) => monthFormat.format(utc(day)),
        day: (day: PlainDate) =>
            Number(
                asciiDigits(
                    dayFormat.formatToParts(utc(day)).find(part => part.type === 'day')?.value ?? ''
                )
            )
    };
}

function localeFor(code: string): DateLocale {
    const locale = TestBed.inject(DateLocale);
    locale.setLocale(code);
    return locale;
}

describe.each(LOCALES)('the %s calendar', code => {
    it('finds each month and its days as Intl writes them, for every day of 30 years', () => {
        const locale = localeFor(code);
        const model = intlModel(code);
        let day: PlainDate = '2000-01-01';
        let monthStart: PlainDate = locale.startOfMonth(day);
        let previousMonth = model.month(addPlainDays(day, -1));
        for (let step = 0; step < 365 * 30; step++, day = addPlainDays(day, 1)) {
            const month = model.month(day);
            if (month !== previousMonth) {
                expect(model.day(day), `${code} ${day} starts ${month}`).toBe(1);
                monthStart = day;
                previousMonth = month;
            }
            expect(locale.startOfMonth(day), `${code} ${day}`).toBe(monthStart);
            expect(locale.dayOfMonth(day), `${code} ${day}`).toBe(model.day(day));
            const end = locale.endOfMonth(day);
            expect(model.month(end), `${code} ${day} end`).toBe(month);
            expect(model.month(addPlainDays(end, 1)), `${code} ${day} after end`).not.toBe(month);
        }
    });

    it('splits each year into 12 or 13 whole months, and finds each day by its numbers', () => {
        const locale = localeFor(code);
        const model = intlModel(code);
        let yearStart = locale.startOfYear('1990-06-01');
        for (let year = 0; year < 60; year++) {
            const months = locale.monthsOfYear(yearStart);
            const context = `${code} year from ${yearStart}`;
            expect(months[0], context).toBe(yearStart);
            expect([12, 13], context).toContain(months.length);
            for (const [index, start] of months.entries()) {
                expect(model.day(start), `${context} month ${index}`).toBe(1);
                const next = months[index + 1];
                if (next) expect(addPlainDays(locale.endOfMonth(start), 1), context).toBe(next);
                expect(locale.startOfYear(locale.endOfMonth(start)), context).toBe(yearStart);
            }
            const last = months[months.length - 1] ?? yearStart;
            const nextYear = addPlainDays(locale.endOfMonth(last), 1);
            expect(locale.sameYear(nextYear, yearStart), context).toBe(false);
            expect(locale.sameYear(locale.endOfMonth(last), yearStart), context).toBe(true);
            // Every month's 1st and last day read back from the calendar's own numbers.
            const calendarYear = locale.calendarYear(yearStart);
            for (const [index, start] of months.entries()) {
                expect(locale.fromCalendar(calendarYear, index + 1, 1), context).toBe(start);
                const end = locale.endOfMonth(start);
                expect(
                    locale.fromCalendar(calendarYear, index + 1, locale.dayOfMonth(end)),
                    context
                ).toBe(end);
                expect(
                    locale.fromCalendar(calendarYear, index + 1, locale.dayOfMonth(end) + 1),
                    context
                ).toBeNull();
            }
            expect(locale.fromCalendar(calendarYear, months.length + 1, 1), context).toBeNull();
            expect(locale.addYears(yearStart, 1), context).toBe(nextYear);
            yearStart = nextYear;
        }
    });

    it('adds months and years as the calendar counts them, through 1,000 random steps', () => {
        const locale = localeFor(code);
        const model = intlModel(code);
        const random = seededRandom(code.length * 104_729);
        for (let step = 0; step < 1_000; step++) {
            const day = addPlainDays('1950-01-01', random.int(0, 365 * 100));
            const count = random.int(-30, 30);
            const context = `${code} seed ${random.seed} step ${step}: ${day} + ${count}`;
            const moved = locale.addMonths(day, count);
            // Counted month by month in the model.
            let start = locale.startOfMonth(day);
            for (let month = 0; month < Math.abs(count); month++) {
                start =
                    count > 0
                        ? addPlainDays(locale.endOfMonth(start), 1)
                        : locale.startOfMonth(addPlainDays(start, -1));
            }
            expect(locale.startOfMonth(moved), context).toBe(start);
            const lastDay = locale.dayOfMonth(locale.endOfMonth(start));
            expect(locale.dayOfMonth(moved), context).toBe(
                Math.min(locale.dayOfMonth(day), lastDay)
            );

            const years = random.int(-5, 5);
            const later = locale.addYears(day, years);
            expect(
                locale.calendarYear(later) - locale.calendarYear(day),
                `${context} years ${years}`
            ).toBe(years);
            expect(model.day(later) <= model.day(day), context).toBe(true);
        }
    });
});

describe('month names', () => {
    it('are the calendar months, in order', () => {
        const locale = localeFor('fa-IR');
        const names = locale.monthNames('long');
        expect(names).toHaveLength(12);
        expect(names[0]).toBe(
            locale.format(locale.fromCalendar(1405, 1, 1) ?? '', { month: 'long' })
        );
        expect(localeFor('he-IL-u-ca-hebrew').monthNames('long')).toHaveLength(13);
        expect(localeFor('en-US').monthNames('long')[0]).toBe('January');
    });
});

describe('days of the calendar grid', () => {
    it('end their year, and are numbered in the locale’s digits', () => {
        expect(localeFor('en-US').endOfYear('2026-05-05')).toBe('2026-12-31');
        expect(localeFor('en-US').dayLabel('2026-05-05')).toBe('5');
        const persian = localeFor('fa-IR');
        expect(persian.endOfYear('2026-05-05')).toBe('2027-03-20');
        expect(persian.dayLabel('2026-05-05')).toBe('۱۵');
    });

    it('are found by number, held to the days the month has', () => {
        const locale = localeFor('en-US');
        expect(locale.dayInMonth('2026-02-10', 31)).toBe('2026-02-28');
        expect(locale.dayInMonth('2026-02-10', 5)).toBe('2026-02-05');
    });

    it.each(['en-US', 'fa-IR', 'he-IL-u-ca-hebrew', 'am-ET-u-ca-ethiopic', 'zh-CN-u-ca-chinese'])(
        'stay in the plain dates at the first and last year, in %s',
        code => {
            const locale = localeFor(code);
            for (const [day, step] of [
                ['0000-01-01', -1],
                ['9999-12-31', 1]
            ] as const) {
                const edge = locale.startOfMonth(day);
                expect(locale.sameMonth(locale.addMonths(edge, step), edge), day).toBe(true);
                const months = locale.monthsOfYear(day);
                expect(new Set(months).size, day).toBe(months.length);
                expect(months, day).toContain(edge);
            }
        }
    );
});
