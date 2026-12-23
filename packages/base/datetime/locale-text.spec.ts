// Writes dates and times in 46 locales and reads them back, 
// as a user who edits the text an input wrote would. 
// Covers native digits, invisible direction marks, literal words such as `г.`, 
// the Buddhist era, non-Gregorian calendars, folded names and typed text that is no date.

import { TestBed } from '@angular/core/testing';
import { seededRandom } from '@durusu/base/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DateLocale } from './date-locale';
import { asciiDigits, foldText, readableText } from './locale-text';
import { formatDateTokens, localeDateOrder, parseDateTokens, parsePlainDate } from './date-text';
import { addPlainDays, plainTimeFromSeconds, todayPlainDate } from './plain';
import { listTimes, parsePlainTime, parseTimeInterval, timeFormatOptions } from './time-text';

// Thousands of steps each; a busy machine needs more than the default five seconds.
vi.setConfig({ testTimeout: 60_000 });

const LOCALES = [
    'en-US',
    'en-GB',
    'en-CA',
    'en-AU',
    'en-IN',
    'fr-FR',
    'fr-CA',
    'de-DE',
    'de-CH',
    'es-ES',
    'es-MX',
    'pt-BR',
    'it-IT',
    'nl-NL',
    'pl-PL',
    'hu-HU',
    'sv-SE',
    'fi-FI',
    'da-DK',
    'nb-NO',
    'cs-CZ',
    'ru-RU',
    'uk-UA',
    'bg-BG',
    'kk-KZ',
    'el-GR',
    'tr-TR',
    'he-IL',
    'ar-EG',
    'ar-SA',
    'ar-MA',
    'ja-JP',
    'ko-KR',
    'zh-CN',
    'zh-TW',
    'hi-IN',
    'bn-BD',
    'mr-IN',
    'ne-NP',
    'my-MM',
    'sw-KE',
    'am-ET',
    'vi-VN',
    'id-ID',
    'lt-LT',
    'sq-AL'
];

/** Locales whose calendar has its own months, which write and read dates in that calendar. */
const CALENDAR_LOCALES = [
    'fa-IR',
    'ps-AF',
    'ar-SA-u-ca-islamic-umalqura',
    'ar-u-ca-islamic-civil',
    'am-ET-u-ca-ethiopic',
    'hi-IN-u-ca-indian'
];

/** Every locale, with others in calendars of their own months and in the Buddhist era. */
const EVERY_CALENDAR = [
    ...LOCALES,
    ...CALENDAR_LOCALES,
    'he-IL-u-ca-hebrew',
    'zh-CN-u-ca-chinese',
    'th-TH'
];

const NUMERIC_DATE: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric'
};
const PADDED_DATE: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
};
const SHORT_YEAR_DATE: Intl.DateTimeFormatOptions = {
    year: '2-digit',
    month: 'numeric',
    day: 'numeric'
};

let locale: DateLocale;

beforeEach(() => {
    TestBed.configureTestingModule({});
    locale = TestBed.inject(DateLocale);
});

/** Seeded random plain dates from 1950 to 2099, so two-digit years fall in this century. */
function randomDates(seed: number, count: number): string[] {
    const random = seededRandom(seed);
    return Array.from({ length: count }, () => addPlainDays('1950-01-01', random.int(0, 54_786)));
}

describe('digits and marks', () => {
    it('reads the digits of every numbering system Intl writes as ASCII', () => {
        for (const numberingSystem of (
            Intl as unknown as { supportedValuesOf(key: string): string[] }
        ).supportedValuesOf('numberingSystem')) {
            const format = new Intl.NumberFormat('en', { numberingSystem, useGrouping: false });
            const written = format.format(1_234_567_890);
            // Systems that are not decimal, such as Roman numerals, write other text.
            if (!/^\p{Nd}+$/u.test(written)) continue;
            expect(asciiDigits(written), numberingSystem).toBe('1234567890');
        }
    });

    it('drops invisible direction marks and keeps everything else', () => {
        expect(readableText('‏٧‏/١١/٢٠٢٦؜')).toBe('7/11/2026');
        expect(readableText('9:30 PM')).toBe('9:30 PM');
    });

    it('folds names typed in any case or without accents', () => {
        expect(foldText('KASIM', 'tr')).toBe(foldText('Kasım', 'tr'));
        expect(foldText('ΝΟΕΜΒΡΙΟΥ', 'el')).toBe(foldText('Νοεμβρίου', 'el'));
        expect(foldText('fevrier', 'fr')).toBe(foldText('février', 'fr'));
    });
});

describe('numeric dates in every locale', () => {
    it('reads back what the locale writes, padded, unpadded and with two-digit years', () => {
        const dates = [
            ...randomDates(1, 40),
            '2000-02-29',
            '2033-11-22',
            '2099-12-31',
            '1999-01-01'
        ];
        for (const code of LOCALES) {
            locale.setLocale(code);
            for (const options of [NUMERIC_DATE, PADDED_DATE, SHORT_YEAR_DATE]) {
                for (const date of dates) {
                    const written = locale.format(date, options);
                    // A two-digit year is read in this century, so earlier years cannot come back.
                    if (options === SHORT_YEAR_DATE && date < '2000') continue;
                    expect(parsePlainDate(written, locale, options), `${code} ${written}`).toBe(
                        date
                    );
                }
            }
        }
    });

    it('finds the order of the numbers from a written date, whatever digits the locale writes', () => {
        const orders: Record<string, string> = {};
        for (const code of [
            'en-US',
            'en-GB',
            'ja-JP',
            'ar-EG',
            'bn-BD',
            'th-TH',
            'hu-HU',
            'ko-KR'
        ]) {
            locale.setLocale(code);
            orders[code] = localeDateOrder(locale, NUMERIC_DATE).join(' ');
        }
        expect(orders).toEqual({
            'en-US': 'month day year',
            'en-GB': 'day month year',
            'ja-JP': 'year month day',
            'ar-EG': 'day month year',
            'bn-BD': 'day month year',
            'th-TH': 'day month year',
            'hu-HU': 'year month day',
            'ko-KR': 'year month day'
        });
    });

    it('reads Buddhist-era years in Thai, four digits or two', () => {
        locale.setLocale('th-TH');
        expect(locale.calendar()).toBe('buddhist');
        expect(locale.format('2026-11-07', NUMERIC_DATE)).toBe('7/11/2569');
        expect(parsePlainDate('7/11/2569', locale, NUMERIC_DATE)).toBe('2026-11-07');
        expect(parsePlainDate('7/11/69', locale, NUMERIC_DATE)).toBe('2026-11-07');
        expect(parsePlainDate('2026-11-07', locale, NUMERIC_DATE)).toBe('2026-11-07');
    });

    it('reads numbers in a calendar with its own months, as the locale writes them', () => {
        const dates = [...randomDates(4, 60), '2000-02-29', '2026-03-20', '2026-03-21'];
        for (const code of CALENDAR_LOCALES) {
            locale.setLocale(code);
            const century = Math.floor(locale.calendarYear(todayPlainDate()) / 100);
            for (const options of [NUMERIC_DATE, PADDED_DATE, SHORT_YEAR_DATE]) {
                for (const date of dates) {
                    // A two-digit year is read in this century of the calendar.
                    const year = locale.calendarYear(date);
                    if (options === SHORT_YEAR_DATE && Math.floor(year / 100) !== century) continue;
                    const written = locale.format(date, options);
                    expect(parsePlainDate(written, locale, options), `${code} ${written}`).toBe(
                        date
                    );
                }
            }
        }
        locale.setLocale('fa-IR');
        expect(parsePlainDate('1405/8/16', locale, NUMERIC_DATE)).toBe('2026-11-07');
        expect(parsePlainDate('۱۴۰۵/۸/۱۶', locale, NUMERIC_DATE)).toBe('2026-11-07');
        expect(parsePlainDate('1405/12/30', locale, NUMERIC_DATE)).toBeNull();
        expect(parsePlainDate('1403/12/30', locale, NUMERIC_DATE)).toBe('2025-03-20');
        expect(parsePlainDate('1405/13/1', locale, NUMERIC_DATE)).toBeNull();
    });

    it('reads a calendar that writes its months as names by name only', () => {
        for (const code of ['he-IL-u-ca-hebrew', 'zh-CN-u-ca-chinese']) {
            locale.setLocale(code);
            const written = locale.format('2026-11-07', NUMERIC_DATE);
            expect(parsePlainDate(written, locale, NUMERIC_DATE), `${code} ${written}`).toBe(
                '2026-11-07'
            );
            expect(parsePlainDate('5787/2/27', locale, NUMERIC_DATE), code).toBeNull();
        }
    });

    it('refuses impossible days and numbers in the wrong count', () => {
        locale.setLocale('en-US');
        for (const text of ['2/30/2026', '13/1/2026', '0/1/2026', '1/2', '1/2/3/4']) {
            expect(parsePlainDate(text, locale, NUMERIC_DATE), text).toBeNull();
        }
    });
});

describe('dates with month names', () => {
    it('reads the long and medium dates every locale writes', () => {
        const options: Intl.DateTimeFormatOptions[] = [
            { year: 'numeric', month: 'long', day: 'numeric' },
            { year: 'numeric', month: 'short', day: 'numeric' }
        ];
        const failures: string[] = [];
        for (const code of EVERY_CALENDAR) {
            locale.setLocale(code);
            for (const format of options) {
                for (const date of randomDates(2, 6)) {
                    const written = locale.format(date, format);
                    // Read with the numeric form, as a typed date is, and with its own form.
                    for (const form of [NUMERIC_DATE, format]) {
                        const read = parsePlainDate(written, locale, form);
                        if (read !== date) failures.push(`${code} ${written} → ${read}`);
                    }
                }
            }
        }
        // Locales that write the month as a genitive or with extra words, such as Russian
        // "7 нояб. 2026 г.", are read only when their words are the stand-alone names.
        expect(failures).toEqual([]);
    });

    it('reads English names in any locale, a weekday is skipped, and no name means no date', () => {
        locale.setLocale('de-DE');
        expect(parsePlainDate('7 Nov 2026', locale, NUMERIC_DATE)).toBe('2026-11-07');
        expect(parsePlainDate('Samstag, 7. November 2026', locale, NUMERIC_DATE)).toBe(
            '2026-11-07'
        );
        locale.setLocale('en-US');
        expect(parsePlainDate('Saturday, November 7, 2026', locale, NUMERIC_DATE)).toBe(
            '2026-11-07'
        );
        expect(parsePlainDate('Nov 7', locale, NUMERIC_DATE)).toBe(
            `${todayPlainDate().slice(0, 4)}-11-07`
        );
    });

    it('reads no date from text a browser would guess at', () => {
        locale.setLocale('en-US');
        const guesses = [
            'a 1',
            'foo 12',
            'hello world 3',
            'abc 2026',
            'x',
            'May',
            'Tuesday',
            '1 x'
        ];
        for (const text of guesses) {
            expect(parsePlainDate(text, locale, NUMERIC_DATE), text).toBeNull();
        }
        expect(parsePlainDate('Nov Dec 7 2026', locale, NUMERIC_DATE)).toBeNull();
        expect(parsePlainDate('Nov 31 2026', locale, NUMERIC_DATE)).toBeNull();
    });

    it('never asks the browser to guess', () => {
        const parse = vi.spyOn(Date, 'parse');
        locale.setLocale('en-US');
        parsePlainDate('November 7, 2026', locale, NUMERIC_DATE);
        parsePlainDate('soon', locale, NUMERIC_DATE);
        expect(parse).not.toHaveBeenCalled();
    });
});

describe('token formats', () => {
    const SEPARATED_FORMATS = [
        'yyyy-mm-dd',
        'dd/mm/yyyy',
        'mm/dd/yy',
        'd.m.yyyy',
        'D, d M yyyy',
        'DD, MM d, yyyy',
        "d 'de' MM 'de' yyyy",
        "yyyy'年'm'月'd'日'",
        'M d yy',
        'dd MM yyyy',
        "'Week of' d MM"
    ];

    it('reads back what it writes, in every locale and format, typed in upper case too', () => {
        const dates = [...randomDates(3, 12), '2000-02-29'];
        for (const code of EVERY_CALENDAR) {
            locale.setLocale(code);
            const today = todayPlainDate();
            const century = Math.floor(locale.calendarYear(today) / 100);
            for (const format of SEPARATED_FORMATS) {
                for (const date of dates) {
                    // A format without a year reads this year of the calendar.
                    if (!format.includes('y') && !locale.sameYear(date, today)) continue;
                    // A two-digit year is read in this century of the calendar.
                    const twoDigits = /(^|[^y])yy($|[^y])/.test(format);
                    if (twoDigits && Math.floor(locale.calendarYear(date) / 100) !== century) {
                        continue;
                    }
                    const written = formatDateTokens(date, format, locale);
                    const context = `${code} "${format}" ${written}`;
                    expect(parseDateTokens(written, format, locale), context).toBe(date);
                    const upper = written.toLocaleUpperCase(code);
                    expect(parseDateTokens(upper, format, locale), `${context} upper`).toBe(date);
                }
            }
        }
    });

    it('reads surrounding spaces, and refuses leftovers and impossible days', () => {
        locale.setLocale('en-US');
        expect(parseDateTokens('  11/07/2026  ', 'mm/dd/yyyy', locale)).toBe('2026-11-07');
        expect(parseDateTokens('11/07/2026x', 'mm/dd/yyyy', locale)).toBeNull();
        expect(parseDateTokens('02/30/2026', 'mm/dd/yyyy', locale)).toBeNull();
        expect(parseDateTokens('', 'mm/dd/yyyy', locale)).toBeNull();
        expect(formatDateTokens('nope', 'mm/dd/yyyy', locale)).toBe('');
    });
});

describe('times in every locale', () => {
    it('reads back what every clock writes, with and without seconds', () => {
        const random = seededRandom(4);
        const seconds = [0, 5 * 60, 12 * 3600, 12 * 3600 + 1800, 86_399, 43_199, 43_200];
        for (let step = 0; step < 30; step++) seconds.push(random.int(0, 86_399));
        for (const code of LOCALES) {
            locale.setLocale(code);
            for (const clock of ['auto', '12h', '24h'] as const) {
                for (const withSeconds of [false, true]) {
                    const options = timeFormatOptions(clock, withSeconds, code);
                    for (const second of seconds) {
                        const time = plainTimeFromSeconds(
                            withSeconds ? second : second - (second % 60),
                            withSeconds
                        );
                        const written = locale.format(time, options);
                        expect(
                            parsePlainTime(written, locale, withSeconds),
                            `${code} ${clock} ${written}`
                        ).toBe(time);
                    }
                }
            }
        }
    });

    it('reads shorthand, and an hour past 12 only without a day period', () => {
        locale.setLocale('en-US');
        const read = (text: string) => parsePlainTime(text, locale);
        expect(['9a', '930p', '12a', '12p', '14h30', '9.30 pm', '0p'].map(read)).toEqual([
            '09:00',
            '21:30',
            '00:00',
            '12:00',
            '14:30',
            '21:30',
            '12:00'
        ]);
        expect(['13a', '13:00 AM', '15 pm', '25:00', '12:60', 'pm', ''].map(read)).toEqual([
            null,
            null,
            null,
            null,
            null,
            null,
            null
        ]);
    });

    it('never reads random text as a time outside the day', () => {
        locale.setLocale('en-US');
        const random = seededRandom(12);
        const characters = '0123456789:.hapmAPM ';
        for (let step = 0; step < 20_000; step++) {
            let text = '';
            for (let index = random.int(0, 9); index > 0; index--)
                text += random.pick([...characters]);
            const time = parsePlainTime(text, locale, true);
            if (time !== null && !/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(time)) {
                throw Error(`"${text}" read as ${time}`);
            }
        }
    });
});

describe('time lists and intervals', () => {
    it('reads an interval as whole seconds and refuses one under half a second', () => {
        expect([0.004, '0.4s', 1e-9, 0, -5, NaN, Infinity, '', 'h'].map(parseTimeInterval)).toEqual(
            [null, null, null, null, null, null, null, null, null]
        );
        expect([1, '1.5', '1h30m', '90s', '15 min', 0.01].map(parseTimeInterval)).toEqual([
            60, 90, 5400, 90, 900, 1
        ]);
    });

    it('lists times for any interval without hanging, inside min and max', () => {
        locale.setLocale('en-GB');
        const random = seededRandom(6);
        const format = timeFormatOptions('24h', false, 'en-GB');
        expect(listTimes({ interval: 0.004, format, seconds: false, locale })).toBeNull();
        for (let step = 0; step < 150; step++) {
            const interval = random.pick([
                random.int(1, 1440),
                `${random.int(1, 90)}s`,
                random.float(0.02, 3)
            ]);
            const min = random.chance() ? plainTimeFromSeconds(random.int(0, 86_399), true) : null;
            const max = random.chance() ? plainTimeFromSeconds(random.int(0, 86_399), true) : null;
            const items = listTimes({ interval, min, max, format, seconds: true, locale }) ?? [];
            const seconds = parseTimeInterval(interval) ?? 1;
            expect(items.length).toBeLessThanOrEqual(Math.ceil(86_400 / seconds));
            for (const [index, item] of items.entries()) {
                expect(item.key % seconds).toBe(0);
                if (min) expect(item.value >= min).toBe(true);
                if (max) expect(item.value <= max).toBe(true);
                if (index) expect(item.key).toBeGreaterThan(items[index - 1]?.key ?? 0);
            }
        }
    });
});

describe('the locale itself', () => {
    it('replaces a locale that is no language tag, rather than failing every format', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        locale.setLocale('en_US');
        expect(locale.locale()).toBe('en-US');
        expect(locale.format('2026-11-07', NUMERIC_DATE)).toBe('11/7/2026');
        expect(warn).toHaveBeenCalledTimes(1);
        locale.setLocale('EN-gb');
        expect(locale.locale()).toBe('en-GB');
    });

    it('gives the first day of the week from week info, a keyword or the region', () => {
        const days: Record<string, number> = {};
        for (const code of [
            'en-US',
            'en-GB',
            'fr-FR',
            'ar-EG',
            'he-IL',
            'dv-MV',
            'en-GB-u-fw-sun'
        ]) {
            locale.setLocale(code);
            days[code] = locale.firstDayOfWeek();
        }
        expect(days).toEqual({
            'en-US': 0,
            'en-GB': 1,
            'fr-FR': 1,
            'ar-EG': 6,
            'he-IL': 0,
            'dv-MV': 5,
            'en-GB-u-fw-sun': 0
        });
    });

    it('gives the same first day from the region table as from week info, where the browser has it', () => {
        const prototype = Intl.Locale.prototype;
        const names = ['getWeekInfo', 'weekInfo'] as const;
        const descriptors = names.map(name => Object.getOwnPropertyDescriptor(prototype, name));
        if (descriptors.every(descriptor => !descriptor)) return;
        const expected: Record<string, number> = {};
        for (const code of LOCALES) {
            locale.setLocale(code);
            expected[code] = locale.firstDayOfWeek();
        }
        try {
            for (const name of names) {
                Object.defineProperty(prototype, name, { value: undefined, configurable: true });
            }
            const fromTable: Record<string, number> = {};
            for (const code of LOCALES) {
                locale.setLocale(code);
                fromTable[code] = locale.firstDayOfWeek();
            }
            expect(fromTable).toEqual(expected);
        } finally {
            names.forEach((name, index) => {
                const descriptor = descriptors[index];
                if (descriptor) Object.defineProperty(prototype, name, descriptor);
                else delete (prototype as unknown as Record<string, unknown>)[name];
            });
        }
    });
});
