// @vitest-environment jsdom
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { DateLocale } from './date-locale';
import {
    listTimes,
    localeClock,
    parsePlainTime,
    parseTimeInterval,
    timeFormatOptions
} from './time-text';

let locale: DateLocale;

beforeEach(() => {
    TestBed.configureTestingModule({});
    locale = TestBed.inject(DateLocale);
    locale.setLocale('en-US');
});

const read = (text: string, withSeconds = false) => parsePlainTime(text, locale, withSeconds);

describe('reading a time as people type it', () => {
    it('with a separator, on a 12- or 24-hour clock', () => {
        expect(read('9:30')).toBe('09:30');
        expect(read('9:30 PM')).toBe('21:30');
        expect(read('9:30PM')).toBe('21:30');
        expect(read(' 21:05 ')).toBe('21:05');
        expect(read('9.30')).toBe('09:30');
        expect(read('9:30:15 pm')).toBe('21:30:15');
        expect(read('2:5p')).toBe('14:05');
    });

    it('shortened: the hour alone, the period a letter, no separator', () => {
        expect(read('9')).toBe('09:00');
        expect(read('9a')).toBe('09:00');
        expect(read('9p')).toBe('21:00');
        expect(read('9 p.m.')).toBe('21:00');
        expect(read('930')).toBe('09:30');
        expect(read('0930')).toBe('09:30');
        expect(read('1430')).toBe('14:30');
        expect(read('930p')).toBe('21:30');
    });

    it('reads 12 AM as midnight, and 12 PM and 12 alone as noon', () => {
        expect(read('12:00 AM')).toBe('00:00');
        expect(read('12:45 AM')).toBe('00:45');
        expect(read('12a')).toBe('00:00');
        expect(read('12:00 PM')).toBe('12:00');
        expect(read('12:00')).toBe('12:00');
        expect(read('12p')).toBe('12:00');
    });

    it('as other languages write it, the day period before the time or after it', () => {
        expect(read('14h30')).toBe('14:30');
        expect(read('14 h 30')).toBe('14:30');
        expect(read('PM 9:30')).toBe('21:30');
        expect(read('9:30 p.m.')).toBe('21:30');
        expect(read('00:05 ч.')).toBe('00:05');
        locale.setLocale('ko-KR');
        expect(read('오후 9:30')).toBe('21:30');
        expect(read('오후 9')).toBe('21:00');
        expect(read('오전 12:10')).toBe('00:10');
        locale.setLocale('zh-CN');
        expect(read('下午9:30')).toBe('21:30');
        locale.setLocale('ja-JP');
        expect(read('午後9:30')).toBe('21:30');
    });

    it('reads back what it writes, on every clock and in every locale', () => {
        for (const code of [
            'en-US',
            'en-GB',
            'fr-FR',
            'de-DE',
            'ko-KR',
            'ja-JP',
            'es-MX',
            'zh-CN'
        ]) {
            locale.setLocale(code);
            for (const clock of ['auto', '12h', '24h'] as const) {
                for (const seconds of [false, true]) {
                    const text = locale.format('21:30:15', timeFormatOptions(clock, seconds, code));
                    expect(read(text, true), `${code} ${clock} "${text}"`).toBe(
                        seconds ? '21:30:15' : '21:30:00'
                    );
                }
            }
        }
    });

    it('reads nothing that is no time', () => {
        for (const text of [
            '',
            ' ',
            'soon',
            '25',
            '24:00',
            '9:60',
            '9:30:60',
            '9:75',
            '13p',
            '13:00 PM',
            '12345',
            '9:30 xm',
            'AM 9:30 PM'
        ]) {
            expect(read(text), text).toBeNull();
        }
    });
});

describe('the clock a time is written on', () => {
    const write = (clock: 'auto' | '12h' | '24h', seconds = false) =>
        locale.format('09:05:07', timeFormatOptions(clock, seconds, locale.locale()));

    it('is the locale’s, or the one asked for', () => {
        expect(write('auto')).toBe('9:05 AM');
        expect(write('24h')).toBe('09:05');
        expect(write('12h', true)).toBe('9:05:07 AM');
        locale.setLocale('en-GB');
        expect(write('auto')).toBe('09:05');
        expect(write('12h')).toBe('9:05 am');
        locale.setLocale('ko-KR');
        expect(write('auto')).toBe('오전 9:05');
        locale.setLocale('ja-JP');
        expect(write('auto')).toBe('09:05');
    });

    it('is 12 hours where the locale writes a day period, and 24 elsewhere', () => {
        expect(['en-US', 'ko-KR', 'es-MX', 'hi-IN'].map(localeClock)).toEqual([
            '12h',
            '12h',
            '12h',
            '12h'
        ]);
        expect(['en-GB', 'fr-FR', 'de-DE', 'ja-JP'].map(localeClock)).toEqual([
            '24h',
            '24h',
            '24h',
            '24h'
        ]);
    });
});

describe('an interval between times', () => {
    it('is minutes as a number, or hours, minutes and seconds as text', () => {
        expect(parseTimeInterval(30)).toBe(1800);
        expect(parseTimeInterval(0.5)).toBe(30);
        expect(parseTimeInterval('15')).toBe(900);
        expect(parseTimeInterval('15m')).toBe(900);
        expect(parseTimeInterval('15 min')).toBe(900);
        expect(parseTimeInterval('1h')).toBe(3600);
        expect(parseTimeInterval('1h30m')).toBe(5400);
        expect(parseTimeInterval('1.5h')).toBe(5400);
        expect(parseTimeInterval('90s')).toBe(90);
    });

    it('is nothing for what is no length', () => {
        for (const value of [0, -5, Number.NaN, '', 'soon', '0m', 'h', null, undefined]) {
            expect(parseTimeInterval(value as never), String(value)).toBeNull();
        }
    });
});

describe('a list of times', () => {
    const format = timeFormatOptions('auto', false, 'en-US');

    it('lists every interval within the limits, the filter’s refusals disabled', () => {
        const times = listTimes({
            interval: '2h',
            min: '08:00',
            max: '14:00',
            filter: time => time !== '12:00',
            format,
            seconds: false,
            locale
        });
        expect(times?.map(time => [time.value, time.label, time.disabled])).toEqual([
            ['08:00', '8:00 AM', false],
            ['10:00', '10:00 AM', false],
            ['12:00', '12:00 PM', true],
            ['14:00', '2:00 PM', false]
        ]);
    });

    it('lists the times given instead, sorted, each once', () => {
        const times = listTimes({
            interval: 30,
            times: ['13:00', '9:00', new Date(2026, 0, 1, 9, 0), 'never'],
            format,
            seconds: false,
            locale
        });
        expect(times?.map(time => time.value)).toEqual(['09:00', '13:00']);
    });

    it('is no list for an interval that is no length', () => {
        expect(listTimes({ interval: 'soon', format, seconds: false, locale })).toBeNull();
    });
});
