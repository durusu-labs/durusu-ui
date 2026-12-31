import { describe, expect, it, vi } from 'vitest';
import {
    addPlainDays,
    addPlainMonths,
    addPlainYears,
    clampPlainDate,
    comparePlainDates,
    comparePlainTimes,
    daysInMonth,
    isPlainDate,
    isPlainDateTime,
    isPlainTime,
    plainDate,
    dateFields,
    plainDayOfWeek,
    plainDaysAround,
    plainWeekColumn,
    plainTimeFromSeconds,
    plainTimeSeconds,
    plainToUtc,
    splitPlainDateTime,
    toPlainDate,
    toPlainDateTime,
    toPlainTime
} from './plain';
import { seededRandom } from '@durusu/base/testing';

describe('plain dates', () => {
    it('are days their month has, written as ISO 8601 writes them', () => {
        expect(['2026-11-07', '2024-02-29', '0099-01-01'].map(isPlainDate)).toEqual([
            true,
            true,
            true
        ]);
        expect(
            ['2026-02-29', '2026-13-01', '2026-11-7', '7/11/2026', 20261107, null].map(isPlainDate)
        ).toEqual([false, false, false, false, false, false]);
    });

    it('are read from a Date, a date-time or an instant, in the page’s time zone', () => {
        expect(toPlainDate(new Date(2026, 10, 7, 23, 59))).toBe('2026-11-07');
        expect(toPlainDate('2026-11-07T14:30')).toBe('2026-11-07');
        expect(toPlainDate(' 2026-11-07 ')).toBe('2026-11-07');
        expect(toPlainDate('2026-11-07T00:30:00Z')).toBe(
            toPlainDate(new Date('2026-11-07T00:30:00Z'))
        );
        expect([toPlainDate(''), toPlainDate('soon'), toPlainDate(new Date(NaN))]).toEqual([
            null,
            null,
            null
        ]);
    });

    it('move by days, months and years, a month’s end held to the shorter month', () => {
        expect(addPlainDays('2026-12-31', 1)).toBe('2027-01-01');
        expect(addPlainDays('2024-03-01', -1)).toBe('2024-02-29');
        expect(addPlainMonths('2026-01-31', 1)).toBe('2026-02-28');
        expect(addPlainMonths('2026-01-15', -2)).toBe('2025-11-15');
        expect(addPlainYears('2024-02-29', 1)).toBe('2025-02-28');
        expect(plainDate(2026, 4, 31)).toBe('2026-04-30');
    });

    it('know their month’s length, and their weekday', () => {
        expect([daysInMonth(2024, 2), daysInMonth(2025, 2), daysInMonth(2025, 12)]).toEqual([
            29, 28, 31
        ]);
        expect(plainDayOfWeek('2026-11-07')).toBe(6);
        expect(plainDayOfWeek('2026-11-08')).toBe(0);
    });

    it('compare and sort as text', () => {
        expect(comparePlainDates('2025-12-31', '2026-01-02')).toBeLessThan(0);
        expect(['2026-11-07', '2025-12-31', '2026-01-02'].sort()).toEqual([
            '2025-12-31',
            '2026-01-02',
            '2026-11-07'
        ]);
    });
});

describe('plain times', () => {
    it('are hours and minutes, with seconds if any, on a 24-hour clock', () => {
        expect(['14:30', '00:00', '23:59:59'].map(isPlainTime)).toEqual([true, true, true]);
        expect(['24:00', '9:30', '14:60', '2:30 PM'].map(isPlainTime)).toEqual([
            false,
            false,
            false,
            false
        ]);
    });

    it('are read from a Date, a date-time or a short hour, padded', () => {
        expect(toPlainTime(new Date(2026, 10, 7, 9, 5))).toBe('09:05');
        expect(toPlainTime(new Date(2026, 10, 7, 9, 5, 30))).toBe('09:05:30');
        expect(toPlainTime('9:30')).toBe('09:30');
        expect(toPlainTime('2026-11-07T14:30:00')).toBe('14:30');
        expect(toPlainTime('14:30', true)).toBe('14:30:00');
        expect([toPlainTime('noon'), toPlainTime('24:00'), toPlainTime(null)]).toEqual([
            null,
            null,
            null
        ]);
    });

    it('compare by the time of day, and wrap round the clock', () => {
        expect(comparePlainTimes('09:30', '09:30:00')).toBe(0);
        expect(comparePlainTimes('09:30', '10:00')).toBeLessThan(0);
        expect(plainTimeFromSeconds(86_400 + 60)).toBe('00:01');
        expect(plainTimeFromSeconds(-60)).toBe('23:59');
    });
});

describe('plain date-times', () => {
    it('are a day and a time, read from a Date or an instant in the page’s time zone', () => {
        expect(isPlainDateTime('2026-11-07T14:30')).toBe(true);
        expect(isPlainDateTime('2026-11-07 14:30')).toBe(false);
        expect(isPlainDateTime('2026-02-30T14:30')).toBe(false);
        expect(toPlainDateTime(new Date(2026, 10, 7, 14, 30))).toBe('2026-11-07T14:30');
        expect(toPlainDateTime('2026-11-07')).toBe('2026-11-07T00:00');
        expect(toPlainDateTime('2026-11-07T14:30:00.000')).toBe('2026-11-07T14:30');
    });
});

describe('as a Date', () => {
    it('is the wall-clock time in UTC, for writing', () => {
        expect(plainToUtc('2026-11-07T14:30')?.toISOString()).toBe('2026-11-07T14:30:00.000Z');
        expect(plainToUtc('14:30:15')?.toISOString()).toBe('2017-01-02T14:30:15.000Z');
        expect(plainToUtc('later')).toBeNull();
    });
});

// Checks plain dates and times against a small calendar model that never touches `Date`,
// over every day of eight centuries, thousands of seeded random steps and the edges of the range.

// Thousands of steps each; a busy machine needs more than the default five seconds.
vi.setConfig({ testTimeout: 60_000 });

/** Days from 1970-01-01 to a Gregorian day, by Howard Hinnant's civil calendar algorithm. */
function modelDayNumber(year: number, month: number, day: number): number {
    const shiftedYear = month <= 2 ? year - 1 : year;
    const era = Math.floor(shiftedYear / 400);
    const yearOfEra = shiftedYear - era * 400;
    const dayOfYear = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
    const dayOfEra =
        yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear;
    return era * 146_097 + dayOfEra - 719_468;
}

/** The Gregorian day of a day number, the inverse of `modelDayNumber()`. */
function modelDay(dayNumber: number): { year: number; month: number; day: number } {
    const shifted = dayNumber + 719_468;
    const era = Math.floor(shifted / 146_097);
    const dayOfEra = shifted - era * 146_097;
    const yearOfEra = Math.floor(
        (dayOfEra -
            Math.floor(dayOfEra / 1460) +
            Math.floor(dayOfEra / 36_524) -
            Math.floor(dayOfEra / 146_096)) /
            365
    );
    const dayOfYear =
        dayOfEra - (365 * yearOfEra + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100));
    const monthIndex = Math.floor((5 * dayOfYear + 2) / 153);
    const day = dayOfYear - Math.floor((153 * monthIndex + 2) / 5) + 1;
    const month = monthIndex + (monthIndex < 10 ? 3 : -9);
    return { year: yearOfEra + era * 400 + (month <= 2 ? 1 : 0), month, day };
}

function modelIsLeap(year: number): boolean {
    return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function modelDaysInMonth(year: number, month: number): number {
    return (
        [31, modelIsLeap(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 0
    );
}

function modelText(day: { year: number; month: number; day: number }): string {
    const pad = (value: number, length = 2) => String(value).padStart(length, '0');
    return `${pad(day.year, 4)}-${pad(day.month)}-${pad(day.day)}`;
}

const FIRST_DAY_NUMBER = modelDayNumber(0, 1, 1);
const LAST_DAY_NUMBER = modelDayNumber(9999, 12, 31);

/** The model's day some days on, held to the first and last plain dates. */
function modelAddDays(text: string, days: number): string {
    const fields = dateFields(text);
    if (!fields) throw Error(`not a date: ${text}`);
    const target = modelDayNumber(fields.year, fields.month, fields.day) + Math.trunc(days);
    return modelText(modelDay(Math.min(LAST_DAY_NUMBER, Math.max(FIRST_DAY_NUMBER, target))));
}

/** The model's day some months on, held to the shorter month and to the range. */
function modelAddMonths(text: string, months: number): string {
    const fields = dateFields(text);
    if (!fields) throw Error(`not a date: ${text}`);
    const monthIndex = fields.year * 12 + fields.month - 1 + Math.trunc(months);
    const year = Math.floor(monthIndex / 12);
    if (year < 0) return '0000-01-01';
    if (year > 9999) return '9999-12-31';
    const month = monthIndex - year * 12 + 1;
    return modelText({ year, month, day: Math.min(fields.day, modelDaysInMonth(year, month)) });
}

describe('plain dates against a calendar model', () => {
    it('agree on every day from 1600 to 2400: validity, month length, weekday and the next day', () => {
        let dayNumber = modelDayNumber(1600, 1, 1);
        const last = modelDayNumber(2400, 12, 31);
        let previous = '';
        for (; dayNumber <= last; dayNumber++) {
            const day = modelDay(dayNumber);
            const text = modelText(day);
            if (!isPlainDate(text)) throw Error(`${text} should be a date`);
            if (daysInMonth(day.year, day.month) !== modelDaysInMonth(day.year, day.month)) {
                throw Error(`${text}: month length`);
            }
            // 1970-01-01 was a Thursday.
            if (plainDayOfWeek(text) !== (((dayNumber + 4) % 7) + 7) % 7) {
                throw Error(`${text}: weekday`);
            }
            if (previous && addPlainDays(previous, 1) !== text) throw Error(`${previous} + 1`);
            if (previous && addPlainDays(text, -1) !== previous) throw Error(`${text} - 1`);
            if (previous && !(comparePlainDates(previous, text) < 0)) throw Error(`${text} order`);
            previous = text;
        }
        expect(previous).toBe('2400-12-31');
    });

    it('agree on the edges of the range and on leap years at every century', () => {
        for (let year = 0; year <= 9999; year += 100) {
            expect(isPlainDate(modelText({ year, month: 2, day: 29 }))).toBe(modelIsLeap(year));
        }
        expect(['0000-01-01', '9999-12-31', '0000-02-29', '2000-02-29'].map(isPlainDate)).toEqual([
            true,
            true,
            true,
            true
        ]);
        expect(['1900-02-29', '2100-02-29', '10000-01-01', '-001-01-01'].map(isPlainDate)).toEqual([
            false,
            false,
            false,
            false
        ]);
        expect(plainDayOfWeek('0000-01-01')).toBe(6);
        expect(plainDayOfWeek('9999-12-31')).toBe(5);
    });

    it('add days, months and years like the model, 20,000 seeded random steps', () => {
        const random = seededRandom(2026_12_02);
        for (let step = 0; step < 20_000; step++) {
            const start = modelText(modelDay(random.int(FIRST_DAY_NUMBER, LAST_DAY_NUMBER)));
            const days = random.chance(0.8) ? random.int(-800, 800) : random.int(-4e6, 4e6);
            const months = random.chance(0.8) ? random.int(-30, 30) : random.int(-130_000, 130_000);
            const context = `seed ${random.seed} step ${step}: ${start}`;
            expect(addPlainDays(start, days), `${context} + ${days} days`).toBe(
                modelAddDays(start, days)
            );
            expect(addPlainMonths(start, months), `${context} + ${months} months`).toBe(
                modelAddMonths(start, months)
            );
            const years = random.int(-50, 50);
            expect(addPlainYears(start, years), `${context} + ${years} years`).toBe(
                modelAddMonths(start, years * 12)
            );
        }
    });

    it('add a fraction as its whole part, ignore counts that are not finite and stay in range', () => {
        expect(addPlainDays('2026-01-31', 1.9)).toBe('2026-02-01');
        expect(addPlainDays('2026-01-31', -0.9)).toBe('2026-01-31');
        expect(addPlainMonths('2026-01-31', 1.5)).toBe('2026-02-28');
        expect([NaN, Infinity, -Infinity].map(count => addPlainDays('2026-01-31', count))).toEqual([
            '2026-01-31',
            '2026-01-31',
            '2026-01-31'
        ]);
        expect(addPlainMonths('2026-01-31', NaN)).toBe('2026-01-31');
        expect(addPlainDays('9999-12-31', 1)).toBe('9999-12-31');
        expect(addPlainDays('0000-01-01', -1)).toBe('0000-01-01');
        expect(addPlainMonths('9999-12-31', 1)).toBe('9999-12-31');
        expect(addPlainYears('0001-06-15', -5)).toBe('0000-01-01');
        expect(addPlainDays('not a date', 3)).toBe('not a date');
    });

    it('hold each field of a built date to its range', () => {
        expect(plainDate(2026, 13, 1)).toBe('2026-12-01');
        expect(plainDate(2026, 0, 1)).toBe('2026-01-01');
        expect(plainDate(2026, 2, 31)).toBe('2026-02-28');
        expect(plainDate(10_000, 1, 1)).toBe('9999-01-01');
        expect(plainDate(-3, 1, 1)).toBe('0000-01-01');
        expect(plainDate(2026.7, 11.2, 7.9)).toBe('2026-11-07');
        expect(plainDate(NaN, NaN, NaN)).toBe('0000-01-01');
        const random = seededRandom(7);
        for (let step = 0; step < 2_000; step++) {
            const built = plainDate(
                random.float(-500, 10_500),
                random.float(-3, 16),
                random.float(-5, 40)
            );
            expect(isPlainDate(built), built).toBe(true);
        }
    });

    it('never read random text as a date unless the model would', () => {
        const random = seededRandom(99);
        const characters = '0123456789-T:/ .';
        for (let step = 0; step < 20_000; step++) {
            const length = random.int(0, 12);
            let text = '';
            for (let index = 0; index < length; index++) text += random.pick([...characters]);
            if (random.chance(0.3)) {
                const day = modelDay(random.int(FIRST_DAY_NUMBER, LAST_DAY_NUMBER));
                text = modelText({ ...day, day: day.day + random.int(-1, 3) });
            }
            const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
            const valid =
                !!match &&
                Number(match[2]) >= 1 &&
                Number(match[2]) <= 12 &&
                Number(match[3]) >= 1 &&
                Number(match[3]) <= modelDaysInMonth(Number(match[1]), Number(match[2]));
            expect(isPlainDate(text), text).toBe(valid);
        }
    });

    it('reads a Date outside the years 0 to 9999 as no date, not as broken text', () => {
        expect(toPlainDate(new Date(8.64e15))).toBeNull();
        expect(toPlainDate(new Date(-8.64e15))).toBeNull();
        expect(toPlainDateTime(new Date(8.64e15))).toBeNull();
        const yearMinusOne = new Date(0);
        yearMinusOne.setFullYear(-1, 5, 1);
        expect(toPlainDate(yearMinusOne)).toBeNull();
    });
});

describe('plain times against seconds of the day', () => {
    it('write and read every second of the day', () => {
        for (let second = 0; second < 86_400; second++) {
            const withSeconds = plainTimeFromSeconds(second, true);
            if (plainTimeSeconds(withSeconds) !== second) throw Error(withSeconds);
            const short = plainTimeFromSeconds(second);
            if (plainTimeSeconds(short) !== second) throw Error(short);
            if (second % 60 === 0 && short.length !== 5) throw Error(`${short} has seconds`);
        }
    });

    it('wrap whole days and drop fractions of a second', () => {
        expect(plainTimeFromSeconds(86_400)).toBe('00:00');
        expect(plainTimeFromSeconds(-1)).toBe('23:59:59');
        expect(plainTimeFromSeconds(3_600.9)).toBe('01:00');
        expect(plainTimeFromSeconds(-86_400 * 3 + 60)).toBe('00:01');
    });

    it('refuse times past the end of the day, leap seconds and loose forms', () => {
        const refused = ['24:00', '23:60', '23:59:60', '-01:00', '9:30', '09:3', '0930', '09:30:5'];
        expect(refused.map(isPlainTime)).toEqual(refused.map(() => false));
        expect(['00:00', '23:59', '23:59:59'].map(isPlainTime)).toEqual([true, true, true]);
        expect(toPlainTime('9:30')).toBe('09:30');
        expect(toPlainTime(' 23:59:59 ', false)).toBe('23:59:59');
        expect(toPlainTime('23:59:00', true)).toBe('23:59:00');
        expect(comparePlainTimes('09:30', '09:30:00')).toBe(0);
    });
});

describe('plain date-times and zoned text', () => {
    it('take a fraction of a second only after seconds', () => {
        expect(splitPlainDateTime('2026-11-07T14:30:15.123')).toEqual({
            date: '2026-11-07',
            time: '14:30:15'
        });
        expect(isPlainDateTime('2026-11-07T14:30.5')).toBe(false);
        expect(toPlainDateTime('2026-11-07T14:30.5')).toBeNull();
        expect(isPlainDateTime('2026-02-29T10:00')).toBe(false);
        expect(isPlainDateTime('2026-11-07T24:00')).toBe(false);
    });

    it('read zoned text as the instant it names, in every offset form, 5,000 seeded instants', () => {
        const random = seededRandom(5);
        const pad = (value: number, length = 2) => String(value).padStart(length, '0');
        for (let step = 0; step < 5_000; step++) {
            // Instants from 1900 to 2200, whole milliseconds.
            const instant = random.int(-2_208_988_800_000, 7_258_118_400_000);
            const offsetMinutes = random.pick([0, random.int(-14 * 60, 14 * 60)]);
            const wall = new Date(instant + offsetMinutes * 60_000);
            const fractionDigits = random.int(0, 9);
            const fraction = fractionDigits
                ? `.${pad(wall.getUTCMilliseconds(), 3).padEnd(fractionDigits, '7').slice(0, fractionDigits)}`
                : '';
            const sign = offsetMinutes < 0 ? '-' : '+';
            const hours = pad(Math.floor(Math.abs(offsetMinutes) / 60));
            const minutes = pad(Math.abs(offsetMinutes) % 60);
            const zone =
                offsetMinutes === 0 && random.chance()
                    ? random.pick(['Z', 'z'])
                    : `${sign}${hours}${random.chance() ? ':' : ''}${minutes}`;
            const text =
                `${pad(wall.getUTCFullYear(), 4)}-${pad(wall.getUTCMonth() + 1)}-` +
                `${pad(wall.getUTCDate())}T${pad(wall.getUTCHours())}:${pad(wall.getUTCMinutes())}` +
                `:${pad(wall.getUTCSeconds())}${fraction}${zone}`;
            // A shortened fraction drops milliseconds only, which plain values do not hold.
            const expected = new Date(instant);
            expect(toPlainDateTime(text, true), text).toBe(toPlainDateTime(expected, true));
            expect(toPlainDate(text), text).toBe(toPlainDate(expected));
            expect(toPlainTime(text, true), text).toBe(toPlainTime(expected, true));
        }
    });

    it('refuse zoned text for impossible days, times or offsets, whatever the browser parses', () => {
        for (const text of [
            '2026-02-30T10:00Z',
            '2026-13-01T10:00Z',
            '2026-11-07T24:00Z',
            '2026-11-07T10:00+24:00',
            '2026-11-07T10:00+05:60',
            '2026-11-07T10:00.5Z',
            '2026-11-07 10:00Z'
        ]) {
            expect([toPlainDate(text), toPlainTime(text), toPlainDateTime(text)], text).toEqual([
                null,
                null,
                null
            ]);
        }
    });

    it('write the wall-clock time as UTC, so no zone moves a written value', () => {
        const random = seededRandom(11);
        for (let step = 0; step < 2_000; step++) {
            const day = modelDay(random.int(FIRST_DAY_NUMBER, LAST_DAY_NUMBER));
            const seconds = random.int(0, 86_399);
            const value = `${modelText(day)}T${plainTimeFromSeconds(seconds, true)}`;
            const utc = plainToUtc(value);
            expect(utc?.getUTCFullYear(), value).toBe(day.year);
            expect(utc?.getUTCMonth(), value).toBe(day.month - 1);
            expect(utc?.getUTCDate(), value).toBe(day.day);
            expect(
                utc ? utc.getUTCHours() * 3600 + utc.getUTCMinutes() * 60 + utc.getUTCSeconds() : -1
            ).toBe(seconds);
        }
        expect(plainToUtc('garbage')).toBeNull();
    });
});

describe('days of a calendar grid', () => {
    it('are held between two limits, either of which may be missing', () => {
        expect(clampPlainDate('2026-05-01', '2026-05-10', null)).toBe('2026-05-10');
        expect(clampPlainDate('2026-05-20', null, '2026-05-10')).toBe('2026-05-10');
        expect(clampPlainDate('2026-05-05', '2026-05-01', '2026-05-10')).toBe('2026-05-05');
        expect(clampPlainDate('2026-05-05', null, null)).toBe('2026-05-05');
    });

    it('stand in the column of their weekday, from any first day', () => {
        // 1 May 2026 is a Friday.
        expect([0, 1, 5, 6].map(first => plainWeekColumn('2026-05-01', first))).toEqual([
            5, 4, 0, 6
        ]);
    });

    it('run on around a day, blank outside the years 0 to 9999', () => {
        expect(plainDaysAround('2026-03-01', 1, 1)).toEqual([
            '2026-02-28',
            '2026-03-01',
            '2026-03-02'
        ]);
        expect(plainDaysAround('0000-01-01', 2, 1)).toEqual([
            null,
            null,
            '0000-01-01',
            '0000-01-02'
        ]);
        expect(plainDaysAround('9999-12-31', 0, 2)).toEqual(['9999-12-31', null, null]);
    });
});
