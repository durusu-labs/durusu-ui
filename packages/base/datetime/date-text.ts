import { DateLocale } from './date-locale';
import { foldText, readableText } from './locale-text';
import { addPlainDays, pad, PlainDate, dateFields, plainDayOfWeek, todayPlainDate } from './plain';

/** A field of a numeric date. */
type DateField = 'day' | 'month' | 'year';

/** The date a locale's way of writing numeric dates is read from, as its numbers differ. */
const SAMPLE_DATE = { text: '2033-11-22', year: 2033, month: 11, day: 22 } as const;

/** How a locale writes a numeric date: the order of its numbers and its literal words. */
interface NumericDateForm {
    /** The order of the day, month and year. */
    readonly order: readonly DateField[];
    /** What the locale's year is ahead of the Gregorian year, such as 543 for the Buddhist era. */
    readonly yearOffset: number;
    /** The Gregorian year before the era's first, such as 2018 for Reiwa, if years restart with eras. */
    readonly eraOffset: number | null;
    /** Whether the locale writes its months as numbers, as the Persian calendar does. */
    readonly numericMonths: boolean;
    /** Literal words the locale writes around the numbers, such as `г.`. */
    readonly words: readonly string[];
}

/**
 * Gets the order a locale writes a numeric date in, read from how it writes one.
 * Defaults to month, day, year when the options write no numbers.
 * @docs-private
 */
export function localeDateOrder(
    locale: DateLocale,
    options: Intl.DateTimeFormatOptions
): readonly DateField[] {
    return numericDateForm(locale, options).order;
}

/** Reads how a locale writes a numeric date from how it writes a date whose numbers differ. */
function numericDateForm(locale: DateLocale, options: Intl.DateTimeFormatOptions): NumericDateForm {
    const segments = locale.formatToSegments(SAMPLE_DATE.text, options);
    const numberOf = (type: DateField) => {
        const segment = segments.find(candidate => candidate.type === type);
        return segment ? Number(readableText(segment.value).replace(/\D/g, '')) : Number.NaN;
    };
    const order = segments
        .map(segment => segment.type)
        .filter((type): type is DateField => type === 'day' || type === 'month' || type === 'year');
    const year = numberOf('year');
    return {
        order: order.length === 3 ? order : ['month', 'day', 'year'],
        yearOffset: Number.isFinite(year) && year > 99 ? year - SAMPLE_DATE.year : 0,
        eraOffset: locale.calendar() === 'japanese' ? eraOffset(JAPANESE_ERAS[0], locale) : null,
        numericMonths: /\d/.test(
            readableText(segments.find(segment => segment.type === 'month')?.value ?? '')
        ),
        words: segments
            .filter(segment => segment.type === 'literal' || segment.type === 'era')
            .map(segment => segment.value.trim())
            .filter(word => /\p{L}/u.test(word))
    };
}

/** A day in each era of the Japanese calendar since it took the Gregorian months, latest first. */
const JAPANESE_ERAS = [
    '2020-01-01',
    '2000-01-01',
    '1950-01-01',
    '1920-01-01',
    '1900-01-01'
] as const;

/** Gets the Gregorian year before the first year of a day's era. */
function eraOffset(day: PlainDate, locale: DateLocale): number {
    const year = locale
        .formatToSegments(day, { year: 'numeric' })
        .find(segment => segment.type === 'year')?.value;
    return Number(day.slice(0, 4)) - Number(readableText(year ?? ''));
}

/** Takes the era out of a typed Japanese date, such as `S53/11/18` or `昭和53年11月18日`. */
function withoutEra(text: string, locale: DateLocale): { text: string; offset: number | null } {
    const code = locale.locale();
    // The first year of an era may be written `元年`.
    const folded = foldText(text, code).replace('元年', '1年');
    for (const day of JAPANESE_ERAS) {
        for (const era of ['long', 'short', 'narrow'] as const) {
            const name = locale
                .formatToSegments(day, { year: 'numeric', era })
                .find(segment => segment.type === 'era')?.value;
            const rest = name ? withoutWord(folded, foldText(name, code)) : folded;
            if (rest !== folded) return { text: rest, offset: eraOffset(day, locale) };
        }
    }
    return { text: folded, offset: null };
}

/** Removes a word wherever it stands alone, so the Hebrew `ב` is not cut out of a month name. */
function withoutWord(text: string, word: string): string {
    let result = text;
    for (let at = result.indexOf(word); at >= 0; at = result.indexOf(word, at + 1)) {
        const letter = (character: string | undefined) => !!character && /\p{L}/u.test(character);
        if (letter(result[at - 1]) || letter(result[at + word.length])) continue;
        result = `${result.slice(0, at)} ${result.slice(at + word.length)}`;
    }
    return result;
}

/** Gets the plain date of a day its month has, or `null`, so 31 February is no date. */
function exactDate(year: number, month: number, day: number): PlainDate | null {
    if (![year, month, day].every(Number.isInteger) || year < 0 || year > 9999) return null;
    const text = `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
    return dateFields(text) ? text : null;
}

/**
 * Gets the year of a typed year in a calendar with its own months,
 * a two-digit one being in this century of the calendar,
 * such as 1400 in the Persian calendar.
 */
function typedCalendarYear(typed: string, locale: DateLocale): number {
    const year = Number(typed);
    if (typed.length > 2) return year;
    return Math.floor(locale.calendarYear(todayPlainDate()) / 100) * 100 + year;
}

/** Gets the Gregorian year of a typed year, a two-digit one being in this century or its era. */
function typedYear(typed: string, form: NumericDateForm): number {
    const year = Number(typed);
    if (form.eraOffset !== null) return typed.length > 2 ? year : year + form.eraOffset;
    if (typed.length > 2) return year - form.yearOffset;
    // The century of the locale's year 2000, such as 2500 in the Buddhist era.
    const century = Math.floor((2000 + form.yearOffset) / 100) * 100;
    return century + year - form.yearOffset;
}

/**
 * Reads a typed date in the locale's order, or `null`.
 * Any separators and digits of any scriptvwork, a four-digit first number is a year,
 * and a two-digit year is this century's. Text with a month name, such as `7 Nov 2026`,
 * is read by the locale's names or the English ones.
 *
 * Dates are read in the locale's calendar, so `1405/8/16` in `fa-IR` is 7 November 2026. A
 * calendar that writes its months as names, such as the Hebrew one, reads them by name only.
 * @param options How the locale writes the date, which gives the order of its numbers.
 */
export function parsePlainDate(
    text: string,
    locale: DateLocale,
    options: Intl.DateTimeFormatOptions
): PlainDate | null {
    let form = numericDateForm(locale, options);
    let written = readableText(text).trim();
    if (form.eraOffset !== null) {
        const typed = withoutEra(written, locale);
        written = typed.text;
        form = { ...form, eraOffset: typed.offset ?? form.eraOffset };
    }
    let readable = written;
    for (const word of form.words) readable = withoutWord(readable, word);
    readable = readable.trim();
    if (!readable) return null;

    const numbers = readable.split(/\D+/).filter(Boolean);
    if (/^[\d\s./\-,]+$/.test(readable)) {
        if (numbers.length !== 3) return null;
        if (!locale.hasGregorianMonths()) return calendarNumbersDate(numbers, locale, form);
        const yearFirst = (numbers[0]?.length ?? 0) === 4;
        const order = yearFirst ? (['year', 'month', 'day'] as const) : form.order;
        const numberOf = (field: DateField) => numbers[order.indexOf(field)] ?? '';
        const yearForm = yearFirst ? { ...form, yearOffset: 0 } : form;
        return exactDate(
            typedYear(numberOf('year'), yearForm),
            Number(numberOf('month')),
            Number(numberOf('day'))
        );
    }
    // With its words, since one may be a letter of a month's name, as in the Hebrew `אדר ב׳`.
    return namedDate(written, locale, form);
}

/** Reads the three typed numbers of a date in a calendar with its own months, or `null`. */
function calendarNumbersDate(
    numbers: readonly string[],
    locale: DateLocale,
    form: NumericDateForm
): PlainDate | null {
    // A calendar whose dates write the month as a name has no month numbers to read.
    if (!form.numericMonths) return null;
    const yearFirst = (numbers[0]?.length ?? 0) > 2;
    const order = yearFirst ? (['year', 'month', 'day'] as const) : form.order;
    const numberOf = (field: DateField) => numbers[order.indexOf(field)] ?? '';
    return locale.fromCalendar(
        typedCalendarYear(numberOf('year'), locale),
        Number(numberOf('month')),
        Number(numberOf('day'))
    );
}

/**
 * Gets the day of a year, a month by its long name and a day in a calendar with its own months,
 * or `null`, as a Hebrew year has no `Adar I` unless it is a leap year.
 */
function namedCalendarDate(
    locale: DateLocale,
    year: number,
    monthName: string,
    day: number
): PlainDate | null {
    const yearStart = locale.fromCalendar(year, 1, 1);
    if (yearStart === null || !Number.isInteger(day) || day < 1) return null;
    const month = locale
        .monthsOfYear(yearStart)
        .find(start => locale.format(start, { month: 'long' }) === monthName);
    if (month === undefined || day > locale.dayOfMonth(locale.endOfMonth(month))) return null;
    return addPlainDays(month, day - 1);
}

/**
 * Reads a date written with a month name and one or two numbers, the day and maybe the year.
 * A number of three or more digits is the year, otherwise the locale's order decides.
 * Month names are found inside words too, as `2月` or Hebrew `בפברואר` write them,
 * and weekday names and the locale's own words, such as `de` or `年`, are skipped.
 */
function namedDate(text: string, locale: DateLocale, form: NumericDateForm): PlainDate | null {
    const code = locale.locale();
    let rest = foldText(text, code);
    let month: string | null = null;
    for (const candidate of monthCandidates(locale)) {
        const at = wordIndex(rest, candidate.name);
        if (at < 0) continue;
        // A second month name makes the date unclear.
        if (month !== null && month !== candidate.month) return null;
        month = candidate.month;
        rest = `${rest.slice(0, at)} ${rest.slice(at + candidate.name.length)}`;
    }
    if (month === null) return null;

    const numbers = rest.match(/\d+/g) ?? [];
    if (numbers.length < 1 || numbers.length > 2) return null;
    const fillers = new Set(
        [...localeWords(locale), ...cyclicYearNames(locale)].map(word =>
            lettersOf(foldText(word, code))
        )
    );
    const weekdays = [
        ...locale.weekdayNames('long'),
        ...locale.weekdayNames('short'),
        ...ENGLISH_WEEKDAYS
    ].map(name => lettersOf(foldText(name, code)));
    for (const word of rest.split(/[^\p{L}\p{M}]+/u).filter(Boolean)) {
        const isWeekday =
            weekdays.includes(word) ||
            ENGLISH_WEEKDAYS.some(name => word.length >= 3 && name.startsWith(word));
        if (!isWeekday && !fillers.has(word) && withoutJoinedWords(word, fillers) !== '') {
            return null;
        }
    }

    const [first = '', second = ''] = numbers;
    const dayFirst = form.order.indexOf('day') < form.order.indexOf('year');
    const yearFirst = first.length > 2 || (second.length <= 2 && !dayFirst);
    const [dayText, yearText] = !second
        ? [first, '']
        : yearFirst
          ? [second, first]
          : [first, second];
    if (!locale.hasGregorianMonths()) {
        const year = yearText
            ? typedCalendarYear(yearText, locale)
            : locale.calendarYear(todayPlainDate());
        return namedCalendarDate(locale, year, month, Number(dayText));
    }
    const year = yearText
        ? typedYear(yearText, form)
        : (dateFields(todayPlainDate())?.year ?? 2000);
    return exactDate(year, Number(month), Number(dayText));
}

/**
 * Removes words of scripts without case from a word they are joined to,
 * as Chinese writes `庚辰年` for the year's name and `年`.
 */
function withoutJoinedWords(word: string, joined: ReadonlySet<string>): string {
    const uncased = [...joined]
        .filter(each => each && !/[\p{Ll}\p{Lu}\p{Lt}]/u.test(each))
        .sort((first, second) => second.length - first.length);
    return uncased.reduce((rest, each) => rest.split(each).join(''), word);
}

/** Keeps only the letters and marks of a word, so `sam.` and `פבר׳` compare as words. */
function lettersOf(word: string): string {
    return word.replace(/[^\p{L}\p{M}]+/gu, '');
}

/**
 * Gets where a name stands in text, or -1. A name in a script with case must stand
 * as a whole word, so `mar` is not found in `omar`; a name in another script
 * may be joined to a word.
 */
function wordIndex(text: string, name: string): number {
    const cased = (character: string | undefined) =>
        !!character && /[\p{Ll}\p{Lu}\p{Lt}]/u.test(character);
    for (let at = text.indexOf(name); at >= 0; at = text.indexOf(name, at + 1)) {
        const joinedBefore = cased(name[0]) && cased(text[at - 1]);
        const joinedAfter = cased(name[name.length - 1]) && cased(text[at + name.length]);
        if (!joinedBefore && !joinedAfter) return at;
    }
    return -1;
}

/** A day in each month whose number is no other field, for reading the locale's month names. */
const MONTH_SAMPLES = Array.from({ length: 12 }, (_, index) => `2017-${pad(index + 1)}-15`);

/** Days in two years of a calendar with its own months, one of them with a leap month. */
const CALENDAR_YEAR_SAMPLES = ['2017-07-01', '2019-07-01'];

/** Days in years of the Chinese calendar with a leap second, third and so on to eleventh month. */
const LEAP_MONTH_SAMPLES = [2023, 2031, 2020, 2028, 2025, 2044, 1995, 2014, 1984, 2033].map(
    year => `${year}-07-01`
);

/** Gets the first day of each month a calendar with its own months may have, leap ones too. */
function everyMonth(locale: DateLocale): PlainDate[] {
    const samples = hasCyclicYears(locale)
        ? [...CALENDAR_YEAR_SAMPLES, ...LEAP_MONTH_SAMPLES]
        : CALENDAR_YEAR_SAMPLES;
    const months = new Map<string, PlainDate>();
    for (const start of samples.flatMap(day => locale.monthsOfYear(day))) {
        months.set(locale.format(start, { month: 'long' }), start);
    }
    return [...months.values()];
}

/** A name a month may be typed as, and the month: its number, or its long name in its year. */
interface MonthCandidate {
    readonly name: string;
    readonly month: string;
}

/**
 * Gets every name a month may be typed as, folded and longest first:
 * the locale's long and short names, stand-alone and as written in dates, and,
 * with the Gregorian months, the English names and their first letters.
 * A month of the Gregorian months is its number, and one of another calendar its long name,
 * as a leap month moves the numbers of the months after it.
 */
function monthCandidates(locale: DateLocale): MonthCandidate[] {
    const code = locale.locale();
    const gregorian = locale.hasGregorianMonths();
    const samples = gregorian ? MONTH_SAMPLES : everyMonth(locale);
    const keys = samples.map((sample, index) =>
        gregorian ? String(index + 1) : locale.format(sample, { month: 'long' })
    );
    const inDates = (month: 'long' | 'short') =>
        samples.map(
            sample =>
                locale
                    .formatToSegments(sample, { day: 'numeric', month })
                    .find(segment => segment.type === 'month')?.value ?? ''
        );
    const standAlone = (month: 'long' | 'short') =>
        samples.map(sample => locale.format(sample, { month }));
    const lists = [
        standAlone('long'),
        standAlone('short'),
        inDates('long'),
        inDates('short'),
        ...(gregorian
            ? [
                  ENGLISH_MONTHS,
                  ENGLISH_MONTHS.map(name => name.slice(0, 3)),
                  ENGLISH_MONTHS.map(name => name.slice(0, 4))
              ]
            : [])
    ];
    const candidates = lists.flatMap(names =>
        names.flatMap((name, index) => {
            const folded = foldText(name, code).trim();
            const undotted = folded.replace(/\.$/, '');
            return (
                [...new Set([folded, undotted])]
                    // Some locales write a month in a date as a number, which is no name.
                    .filter(variant => /\p{L}/u.test(variant))
                    .map(variant => ({ name: variant, month: keys[index] ?? '' }))
            );
        })
    );
    return candidates.sort((first, second) => second.name.length - first.name.length);
}

/** The years of the Chinese calendar's cycle of named years. */
const YEAR_CYCLE = 60;

/** Whether the calendar is the Chinese or Korean one, which name their years and leap months. */
function hasCyclicYears(locale: DateLocale): boolean {
    return ['chinese', 'dangi'].includes(locale.calendar());
}

/**
 * Gets the names the Chinese and Korean calendars give their years in a cycle of 60,
 * such as `庚辰`, which a long date writes beside the year's number.
 */
function cyclicYearNames(locale: DateLocale): string[] {
    if (!hasCyclicYears(locale)) return [];
    return Array.from({ length: YEAR_CYCLE }, (_, offset) =>
        locale
            .formatToSegments(`${2000 + offset}-07-01`, { year: 'numeric' })
            .filter(segment => (segment.type as string) === 'yearName')
            .map(segment => segment.value)
    ).flat();
}

/** Gets the words a locale writes around a long date's fields, such as `de`, `г.` or `年`. */
function localeWords(locale: DateLocale): string[] {
    return (['long', 'short', 'numeric'] as const).flatMap(month =>
        locale
            .formatToSegments(SAMPLE_DATE.text, {
                weekday: 'long',
                day: 'numeric',
                month,
                year: 'numeric'
            })
            .filter(segment => segment.type === 'literal' || segment.type === 'era')
            .flatMap(segment => segment.value.split(/[^\p{L}\p{M}]+/u))
            .filter(Boolean)
    );
}

const ENGLISH_MONTHS = [
    'january',
    'february',
    'march',
    'april',
    'may',
    'june',
    'july',
    'august',
    'september',
    'october',
    'november',
    'december'
];
const ENGLISH_WEEKDAYS = [
    'sunday',
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday'
];

/** The letters a token format reads: day, weekday, month, month name and year. */
type FormatToken = 'd' | 'D' | 'm' | 'M' | 'y';

/** A segment of a token format: a run of one token letter, or literal text. */
type FormatSegment =
    { readonly token: FormatToken; readonly long: boolean } | { readonly text: string };

const FORMAT_TOKENS: ReadonlySet<string> = new Set<FormatToken>(['d', 'D', 'm', 'M', 'y']);

/** Splits a token format into tokens and quoted or other literal text. */
function formatSegments(format: string): FormatSegment[] {
    const segments: FormatSegment[] = [];
    let index = 0;
    while (index < format.length) {
        const character = format[index] ?? '';
        if (character === "'") {
            if (format[index + 1] === "'") {
                segments.push({ text: "'" });
                index += 2;
                continue;
            }
            const closingQuote = format.indexOf("'", index + 1);
            const end = closingQuote === -1 ? format.length : closingQuote;
            segments.push({ text: format.slice(index + 1, end) });
            index = end + 1;
            continue;
        }
        if (!FORMAT_TOKENS.has(character)) {
            segments.push({ text: character });
            index++;
            continue;
        }
        // Two or more of one letter is its long form.
        let runLength = 1;
        while (format[index + runLength] === character) runLength++;
        segments.push({ token: character as FormatToken, long: runLength >= 2 });
        index += runLength;
    }
    return segments;
}

/** A day's numbers in the locale's calendar, and its month's first day. */
interface CalendarNumbers {
    readonly year: number;
    readonly month: number;
    readonly day: number;
    readonly monthStart: PlainDate;
}

/** Gets a day's year, month from 1 and day in the locale's calendar, or `null` for no date. */
function calendarNumbers(value: PlainDate, locale: DateLocale): CalendarNumbers | null {
    const fields = dateFields(value);
    if (!fields) return null;
    const year = locale.calendarYear(value);
    if (locale.hasGregorianMonths()) {
        return { year, month: fields.month, day: fields.day, monthStart: value };
    }
    const monthStart = locale.startOfMonth(value);
    const month = locale.monthsOfYear(value).indexOf(monthStart) + 1;
    return { year, month, day: locale.dayOfMonth(value), monthStart };
}

/**
 * Gets the long and short names of the locale's months for token formats: the 12 Gregorian ones,
 * or every month another calendar may have, such as both `Adar I` and `Adar`.
 */
function tokenMonths(locale: DateLocale): { long: string; short: string }[] {
    if (locale.hasGregorianMonths()) {
        const short = locale.monthNames('short');
        return locale
            .monthNames('long')
            .map((long, index) => ({ long, short: short[index] ?? '' }));
    }
    return everyMonth(locale).map(start => ({
        long: locale.format(start, { month: 'long' }),
        short: locale.format(start, { month: 'short' })
    }));
}

/**
 * Writes a plain date in a token format such as `'mm/dd/yy'`, or `''` for no date.
 * The numbers and names are the locale's calendar's, so `yyyy` is 2569 in `th-TH`
 * and 1405 in `fa-IR`.
 */
export function formatDateTokens(value: PlainDate, format: string, locale: DateLocale): string {
    const date = calendarNumbers(value, locale);
    if (!date) return '';
    let text = '';
    for (const segment of formatSegments(format)) {
        if ('text' in segment) {
            text += segment.text;
            continue;
        }
        const { token, long } = segment;
        const nameStyle = long ? 'long' : 'short';
        if (token === 'd') text += long ? pad(date.day) : String(date.day);
        else if (token === 'D') text += locale.weekdayNames(nameStyle)[plainDayOfWeek(value)];
        else if (token === 'm') text += long ? pad(date.month) : String(date.month);
        else if (token === 'M') text += locale.format(date.monthStart, { month: nameStyle });
        else text += long ? pad(date.year, 4) : pad(date.year % 100);
    }
    return text;
}

/**
 * Reads text written by `formatDateTokens()` as a plain date, or `null` when it does not match.
 * Names match in any case, long or short, and literal text is skipped where present.
 * The numbers and names are the locale's calendar's, as `formatDateTokens()` writes them.
 */
export function parseDateTokens(
    text: string,
    format: string,
    locale: DateLocale
): PlainDate | null {
    const typedText = readableText(text).trim();
    if (!typedText) return null;
    const code = locale.locale();
    let position = 0;
    const thisYear = locale.calendarYear(todayPlainDate());
    let year = thisYear;
    let month = 1;
    let monthName: string | null = null;
    let day = 1;

    const readNumber = (maxDigits: number): number | null => {
        const match = new RegExp(`^\\d{1,${maxDigits}}`).exec(typedText.slice(position));
        if (!match) return null;
        position += match[0].length;
        return Number(match[0]);
    };
    // The longest matching name wins, so `June` is not read as `Jun`.
    // Names match in any case and without accents, so the typed length can differ from
    // the name's.
    const readName = (names: readonly string[]): number | null => {
        let bestIndex = -1;
        let bestLength = 0;
        // A folded name is about as long as the typed one, give or take a letter such as `İ`.
        const lengths = (length: number) => [length, length - 1, length + 1];
        names.forEach((folded, index) => {
            if (!folded) return;
            for (const length of lengths(folded.length)) {
                const typed = typedText.slice(position, position + length);
                if (
                    length > bestLength &&
                    typed.length === length &&
                    foldText(typed, code) === folded
                ) {
                    [bestIndex, bestLength] = [index, length];
                    break;
                }
            }
        });
        if (bestIndex < 0) return null;
        position += bestLength;
        return bestIndex;
    };
    const folded = (names: readonly string[]) => names.map(name => foldText(name, code));
    const months = tokenMonths(locale);
    const longMonthNames = months.map(names => names.long);
    const monthNames = () => folded([...longMonthNames, ...months.map(names => names.short)]);
    const weekdayNames = () =>
        folded([...locale.weekdayNames('long'), ...locale.weekdayNames('short')]);

    for (const segment of formatSegments(format)) {
        if ('text' in segment) {
            for (const character of segment.text) {
                if (foldText(typedText[position] ?? '', code) === foldText(character, code))
                    position++;
            }
            continue;
        }
        const { token, long } = segment;
        let read: number | null;
        if (token === 'd') read = day = readNumber(2) ?? Number.NaN;
        else if (token === 'm') read = month = readNumber(2) ?? Number.NaN;
        else if (token === 'y') {
            read = readNumber(long ? 4 : 2);
            if (read !== null) year = long ? read : Math.floor(thisYear / 100) * 100 + read;
        } else if (token === 'M') {
            read = readName(monthNames());
            if (read !== null) {
                month = (read % longMonthNames.length) + 1;
                monthName = longMonthNames[month - 1] ?? null;
            }
        } else read = readName(weekdayNames());
        if (read === null || Number.isNaN(read)) return null;
    }

    if (position < typedText.length) return null;
    if (locale.hasGregorianMonths()) return locale.fromCalendar(year, month, day);
    // A month typed by name is found by name, as a leap month moves the months after it.
    if (monthName !== null) return namedCalendarDate(locale, year, monthName, day);
    return locale.fromCalendar(year, month, day);
}
