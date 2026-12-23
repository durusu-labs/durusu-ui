// Runs in a real Chromium, through vitest.browser.config.ts, for what a simulated DOM cannot show:
// the browser's own <meter> rules, its own Intl data, which CSS lengths it accepts, and focus
// inside a real shadow root.

import { TestBed } from '@angular/core/testing';
import { seededRandom } from '@durusu/base/testing';
import {
    addPlainDays,
    DateLocale,
    parsePlainDate,
    parsePlainTime,
    plainTimeFromSeconds,
    timeFormatOptions
} from '@durusu/base/datetime';
import { resolveScale, stateOf } from '@durusu/base/meter';
import { cssLengthAttribute } from '@durusu/base/utils';
import { describe, expect, it } from 'vitest';

const LOCALES = [
    'en-US',
    'en-GB',
    'fr-FR',
    'fr-CA',
    'de-DE',
    'es-MX',
    'pt-BR',
    'ru-RU',
    'bg-BG',
    'el-GR',
    'tr-TR',
    'he-IL',
    'ar-EG',
    'ar-SA',
    'fa-IR',
    'hi-IN',
    'bn-BD',
    'mr-IN',
    'ne-NP',
    'my-MM',
    'th-TH',
    'ja-JP',
    'ko-KR',
    'zh-CN',
    'zh-TW',
    'vi-VN',
    'sw-KE',
    'am-ET',
    'lt-LT',
    'cs-CZ'
];

describe('in a real browser', () => {
    it("matches the browser's own <meter> on every held number, 5,000 random meters", () => {
        const meter = document.createElement('meter');
        document.body.append(meter);
        const random = seededRandom(2026);
        const pick = () =>
            random.chance(0.15)
                ? undefined
                : random.chance(0.5)
                  ? random.int(-20, 120)
                  : random.float(-200, 200);
        for (let step = 0; step < 5_000; step++) {
            const numbers = {
                min: pick(),
                max: pick(),
                value: pick(),
                low: pick(),
                high: pick(),
                optimum: pick()
            };
            for (const [name, value] of Object.entries(numbers)) {
                if (value === undefined) meter.removeAttribute(name);
                else meter.setAttribute(name, String(value));
            }
            const scale = resolveScale({
                value: numbers.value ?? 0,
                min: numbers.min ?? 0,
                max: numbers.max ?? Number.NaN,
                low: numbers.low,
                high: numbers.high,
                optimum: numbers.optimum
            });
            const context = `seed ${random.seed} step ${step} ${JSON.stringify(numbers)}`;
            expect(
                {
                    min: meter.min,
                    max: meter.max,
                    value: meter.value,
                    low: meter.low,
                    high: meter.high,
                    optimum: meter.optimum
                },
                context
            ).toEqual({
                min: scale.min,
                max: scale.max,
                value: scale.value,
                low: scale.low,
                high: scale.high,
                optimum: scale.optimum
            });
            expect(['none', 'optimum', 'caution', 'critical']).toContain(stateOf(scale));
        }
        meter.remove();
    });

    it("reads back every date and time the browser's Intl writes, in 30 locales", () => {
        const locale = TestBed.inject(DateLocale);
        const random = seededRandom(5);
        const numeric: Intl.DateTimeFormatOptions = {
            year: 'numeric',
            month: 'numeric',
            day: 'numeric'
        };
        const long: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'long', day: 'numeric' };
        const failures: string[] = [];
        for (const code of LOCALES) {
            locale.setLocale(code);
            for (let index = 0; index < 8; index++) {
                const day = addPlainDays('1950-01-01', random.int(0, 54_000));
                // Every calendar, the Hijri of Chromium's `ar-SA` and the Persian included.
                for (const options of [numeric, long]) {
                    const written = locale.format(day, options);
                    if (parsePlainDate(written, locale, options) !== day)
                        failures.push(`${code} ${written}`);
                }
                const time = plainTimeFromSeconds(random.int(0, 1439) * 60);
                for (const clock of ['auto', '12h', '24h'] as const) {
                    const written = locale.format(time, timeFormatOptions(clock, false, code));
                    if (parsePlainTime(written, locale) !== time)
                        failures.push(`${code} ${clock} ${written}`);
                }
            }
        }
        expect(failures).toEqual([]);
    });

    it("finds the months of the browser's own calendars, day by day for five years", () => {
        const locale = TestBed.inject(DateLocale);
        const failures: string[] = [];
        for (const code of ['ar-SA', 'fa-IR', 'he-IL-u-ca-hebrew', 'zh-CN-u-ca-chinese']) {
            locale.setLocale(code);
            const month = new Intl.DateTimeFormat(code, {
                timeZone: 'UTC',
                year: 'numeric',
                month: 'long'
            });
            const monthOf = (day: string) => month.format(new Date(`${day}T00:00Z`));
            for (let offset = 0; offset < 365 * 5; offset++) {
                const day = addPlainDays('2024-01-01', offset);
                const start = locale.startOfMonth(day);
                const end = locale.endOfMonth(day);
                const fits =
                    monthOf(start) === monthOf(day) &&
                    monthOf(end) === monthOf(day) &&
                    monthOf(addPlainDays(start, -1)) !== monthOf(day) &&
                    monthOf(addPlainDays(end, 1)) !== monthOf(day);
                if (!fits) failures.push(`${code} ${day}: ${start} to ${end}`);
            }
        }
        expect(locale.calendar()).toBe('chinese');
        expect(failures).toEqual([]);
    });

    it('gives only CSS lengths the browser accepts', () => {
        const units = [
            'px',
            'cm',
            'mm',
            'Q',
            'in',
            'pt',
            'pc',
            'em',
            'rem',
            'ex',
            'ch',
            'cap',
            'ic',
            'lh',
            'rlh',
            'vw',
            'vh',
            'vi',
            'vb',
            'vmin',
            'vmax',
            'svh',
            'lvw',
            'dvb',
            'cqw',
            'cqi',
            'cqmin',
            '%'
        ];
        const values: unknown[] = [
            0,
            12,
            '1.5',
            '-3',
            '1e3',
            'auto',
            'calc(1px + 2%)',
            'var(--gap)',
            'min(1px, 2rem)'
        ];
        for (const unit of units) values.push(`1.5${unit}`, `-2${unit.toUpperCase()}`);
        const refused = values
            .map(value => cssLengthAttribute(value as never))
            .filter((length): length is string => length !== undefined)
            .filter(
                length => !CSS.supports('margin-inline-start', length) && !length.startsWith('var(')
            );
        expect(refused).toEqual([]);
    });
});
