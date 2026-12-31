// @vitest-environment jsdom
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { DateLocale } from './date-locale';
import { formatDateTokens, localeDateOrder, parseDateTokens, parsePlainDate } from './date-text';

let locale: DateLocale;
const numeric: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'numeric', day: 'numeric' };

beforeEach(() => {
    TestBed.configureTestingModule({});
    locale = TestBed.inject(DateLocale);
    locale.setLocale('en-US');
});

describe('reading a date as people type it', () => {
    it('in the order the locale writes dates', () => {
        expect(localeDateOrder(locale, numeric)).toEqual(['month', 'day', 'year']);
        expect(parsePlainDate('11/22/2033', locale, numeric)).toBe('2033-11-22');
        locale.setLocale('en-GB');
        expect(localeDateOrder(locale, numeric)).toEqual(['day', 'month', 'year']);
        expect(parsePlainDate('22.11.33', locale, numeric)).toBe('2033-11-22');
        locale.setLocale('ja-JP');
        expect(parsePlainDate('2033/11/22', locale, numeric)).toBe('2033-11-22');
    });

    it('reads a four-digit first number as a year, in any locale', () => {
        expect(parsePlainDate('2033-11-22', locale, numeric)).toBe('2033-11-22');
    });

    it('reads a month’s name through the browser', () => {
        expect(parsePlainDate('July 4, 2025', locale, numeric)).toBe('2025-07-04');
    });

    it('reads nothing that is no date, or a day its month does not have', () => {
        for (const text of ['', 'soon', '2/30/2025', '13/01/2025', '1/2']) {
            expect(parsePlainDate(text, locale, numeric), text).toBeNull();
        }
    });
});

describe('reading what a calendar writes', () => {
    const long: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'long', day: 'numeric' };

    it.each([
        [
            'ja-JP-u-ca-japanese',
            ['1900-05-05', '1920-05-05', '1978-11-18', '1989-03-01', '2026-05-05']
        ],
        ['en-US-u-ca-japanese', ['1920-05-05', '1978-11-18', '2019-06-01', '2026-05-05']],
        ['zh-CN-u-ca-chinese', ['1984-12-01', '2023-04-01', '2033-12-25', '2050-05-06']],
        ['he-IL-u-ca-hebrew', ['2023-03-01', '2024-02-15', '2024-03-13']]
    ])('in %s, with its eras and leap months', (code, days) => {
        locale.setLocale(code);
        for (const options of [numeric, long]) {
            for (const day of days) {
                const text = locale.format(day, options);
                expect(parsePlainDate(text, locale, options), text).toBe(day);
            }
        }
    });

    it('takes a short Japanese year as one of the era of today, and a long one as Gregorian', () => {
        locale.setLocale('ja-JP-u-ca-japanese');
        expect(parsePlainDate('8/5/5', locale, numeric)).toBe('2026-05-05');
        expect(parsePlainDate('1978/11/18', locale, numeric)).toBe('1978-11-18');
        expect(parsePlainDate('令和元年6月1日', locale, long)).toBe('2019-06-01');
        expect(formatDateTokens('1978-11-18', 'yyyy/mm/dd', locale)).toBe('1978/11/18');
    });
});

describe('token formats', () => {
    it('write each token', () => {
        expect(formatDateTokens('2025-07-04', 'mm/dd/yy', locale)).toBe('07/04/2025');
        expect(formatDateTokens('2025-07-04', 'dd.mm.y', locale)).toBe('04.07.25');
        expect(formatDateTokens('2025-07-04', 'm/d/yy', locale)).toBe('7/4/2025');
        expect(formatDateTokens('2025-07-04', 'DD, MM d', locale)).toBe('Friday, July 4');
        expect(formatDateTokens('2025-07-04', 'D M', locale)).toBe('Fri Jul');
        expect(formatDateTokens('2025-07-04', "'day' d ''yy", locale)).toBe("day 4 '2025");
        expect(formatDateTokens('soon', 'dd', locale)).toBe('');
    });

    it('read back what they write', () => {
        for (const format of ['mm/dd/yy', 'dd.mm.y', 'DD, MM d, yy', "'on' M d yy", 'dd M yyyy']) {
            const text = formatDateTokens('2025-07-04', format, locale);
            expect(parseDateTokens(text, format, locale), `${format} "${text}"`).toBe('2025-07-04');
        }
    });

    it('read names whatever their case, long or short', () => {
        expect(parseDateTokens('jUnE 3 2025', 'M d yy', locale)).toBe('2025-06-03');
        expect(parseDateTokens('Jun 3 2025', 'MM d yy', locale)).toBe('2025-06-03');
    });

    it('read nothing that does not match, or names a day the month does not have', () => {
        expect(parseDateTokens('02/30/2025', 'mm/dd/yy', locale)).toBeNull();
        expect(parseDateTokens('12/05/2025x', 'mm/dd/yy', locale)).toBeNull();
        expect(parseDateTokens('ab/05/2025', 'mm/dd/yy', locale)).toBeNull();
        expect(parseDateTokens('', 'mm/dd/yy', locale)).toBeNull();
    });
});
