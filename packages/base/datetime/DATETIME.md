# Durusu Base — Datetime

`@durusu/base/datetime` is the date and time entry point of the base. It gives dates and times with no time zone as plain text values, a service that writes them in the app's locale and counts in the locale's own calendar, functions that read what a person types, and the base class of every date or time input. The calendar, the datepicker and the timepicker are built on it.

```ts
import { DateLocale, parsePlainDate, toPlainDate } from '@durusu/base/datetime';
```

It needs no date library. Everything it knows about locales and calendars comes from the browser's `Intl`.

## Plain values

A value is an ISO 8601 string with no time zone:

| Type            | Example                 | Holds                                   |
| --------------- | ----------------------- | --------------------------------------- |
| `PlainDate`     | `'2026-11-07'`          | A calendar day, in the years 0 to 9999. |
| `PlainTime`     | `'14:30'`, `'14:30:15'` | A time of day on a 24-hour clock.       |
| `PlainDateTime` | `'2026-11-07T14:30'`    | A day and a time of day.                |

They are strings, so they sort as text, compare with `===`, and go into a form or to a server as they are. A day is the same day wherever the page is opened, because no zone is attached to move it.

### Building and reading

| Function                                              | Does                                                                  |
| ----------------------------------------------------- | --------------------------------------------------------------------- |
| `plainDate(year, month, day)`                         | Builds a date. Months count from 1, and each number is held in range. |
| `plainDateTime(date, time)`                           | Joins a date and a time.                                              |
| `todayPlainDate()`                                    | Today, in the page's time zone.                                       |
| `toPlainDate()`, `toPlainTime()`, `toPlainDateTime()` | Read a `Date` or a string, or give `null`.                            |
| `isPlainDate()`, `isPlainTime()`, `isPlainDateTime()` | Type guards.                                                          |

The `to…` functions read a `Date`, or a string with `Z` or an offset, in the page's time zone, so a late evening never moves to the next day. An offset may be written with or without a colon. A `Date` outside the years 0 to 9999 is no value. `toPlainTime()` and `toPlainDateTime()` take a second argument that says whether to keep seconds.

### Taking apart and counting

| Function                                    | Does                                                                   |
| ------------------------------------------- | ---------------------------------------------------------------------- |
| `dateFields(value)`                         | The `year`, `month` and `day` of a date, as a `DateFields`, or `null`. |
| `splitPlainDateTime(value)`                 | The `date` and `time` of a date-time, or `null`.                       |
| `plainTimeSeconds(value)`                   | Seconds since midnight, or `null`.                                     |
| `plainTimeFromSeconds(total, withSeconds?)` | The time at some seconds since midnight.                               |
| `plainDayOfWeek(value)`                     | The day of the week, from 0 for Sunday to 6 for Saturday.              |
| `daysInMonth(year, month)`                  | The number of days in a Gregorian month.                               |

### Arithmetic

| Function                                 | Does                                                                 |
| ---------------------------------------- | -------------------------------------------------------------------- |
| `addPlainDays(value, days)`              | The date some days later, or earlier for a negative count.           |
| `addPlainMonths(value, months)`          | Some months later. The day is held to the shorter month.             |
| `addPlainYears(value, years)`            | Some years later. 29 February becomes 28 February.                   |
| `comparePlainDates(first, second)`       | Negative, zero or positive, as a sort function wants.                |
| `clampPlainDate(value, min, max)`        | Holds a date between two limits, either of which may be `null`.      |
| `plainWeekColumn(value, firstDayOfWeek)` | A day's place in a week that starts on a given day, from 0.          |
| `plainDaysAround(value, before, after)`  | The days around a day, in order, `null` outside the years 0 to 9999. |
| `comparePlainTimes(first, second)`       | Compares by seconds, so `'09:30'` equals `'09:30:00'`.               |

A fraction is rounded towards zero, a count that is not finite changes nothing, and results stay within the years 0 to 9999. These count in Gregorian months and years. To count in the locale's calendar, use `DateLocale`.

## DateLocale

`DateLocale` is a service that writes plain values in a locale and knows the locale's names, week and calendar. Its locale defaults to the app's `LOCALE_ID`.

```ts
private readonly _locale = inject(DateLocale);

readonly title = computed(() =>
  this._locale.format(this.month(), { month: 'long', year: 'numeric' })
);
```

| Member                                     | Does                                                                                     |
| ------------------------------------------ | ---------------------------------------------------------------------------------------- |
| `locale`                                   | Signal of the locale. Text computed from it follows a change.                            |
| `setLocale(locale)`                        | Changes it. Text that is no language tag becomes `en-US`, with a warning in development. |
| `format(value, options)`                   | Writes a value with `Intl.DateTimeFormat` options, or `''`.                              |
| `formatToSegments(value, options)`         | The same split up, one segment for each number, name and separator, or `[]`.             |
| `monthNames(style)`, `weekdayNames(style)` | Names, `'long'`, `'short'` or `'narrow'`. Weekdays start at Sunday.                      |
| `firstDayOfWeek()`                         | From 0 for Sunday. A `-u-fw-` keyword in the locale wins.                                |
| `dayPeriods()`                             | The locale's words for morning and afternoon, as `am` and `pm`.                          |
| `calendar()`                               | The calendar the locale writes dates in, such as `'gregory'` or `'buddhist'`.            |

Values are written as wall-clock times, so no zone and no clock change moves them. Where the browser has no week information, the first day of the week is the usual one for the locale's region.

### The locale's calendar

In `fa-IR` a month is a Persian month, in `ar-SA` a Hijri one, and in `th-TH` the year is 2569. The values stay Gregorian plain dates throughout. Only the counting follows the calendar.

| Method                                                | Does                                                                   |
| ----------------------------------------------------- | ---------------------------------------------------------------------- |
| `startOfMonth(day)`, `endOfMonth(day)`                | The first and last day of a day's month.                               |
| `startOfYear(day)`, `endOfYear(day)`                  | The first and last day of a day's year, such as 1 Farvardin.           |
| `monthsOfYear(day)`                                   | The first day of each month of the year: 12 of them, or 13.            |
| `addMonths(day, count)`, `addYears(day, count)`       | Later or earlier, held to the shorter month's last day.                |
| `sameMonth(first, second)`, `sameYear(first, second)` | Whether two days share a month or a year.                              |
| `dayInMonth(day, dayOfMonth)`                         | A day of the same month by its number, held to the days it has.        |
| `dayLabel(day)`                                       | The day's number in its month, in the locale's digits.                 |
| `dayOfMonth(day)`, `calendarYear(day)`                | The day's number in its month, and its year as the calendar counts it. |
| `fromCalendar(year, month, day)`                      | The plain date of a calendar's own date, or `null` if it has none.     |
| `hasGregorianMonths()`                                | Whether the months and days are the Gregorian ones.                    |

`hasGregorianMonths()` is true for the Gregorian, Buddhist, Japanese and Minguo calendars, which differ only in how they count years. It is false for the Persian, Hijri, Hebrew and Chinese calendars. `monthNames()` gives the calendar's own months, its first month first, and 13 of them for the Hebrew calendar. The Japanese calendar starts its years again with each era, so `calendarYear()` gives its Gregorian year. Years of those calendars are found from 700 CE on.

## Reading and writing dates as text

| Function                                  | Does                                                       |
| ----------------------------------------- | ---------------------------------------------------------- |
| `parsePlainDate(text, locale, options)`   | Reads a typed date in the locale's order, or gives `null`. |
| `formatDateTokens(value, format, locale)` | Writes a date in a token format such as `'dd/mm/yyyy'`.    |
| `parseDateTokens(text, format, locale)`   | Reads text written in a token format, or gives `null`.     |

`parsePlainDate()` is forgiving about what a person types:

- Any separator works, and so do digits of any script.
- A four-digit first number is a year. A two-digit year is in this century.
- Text with a month name, such as `7 Nov 2026`, is read by the locale's names or the English ones, in any case and with or without accents.
- Dates are read in the locale's calendar, so `1405/8/16` in `fa-IR` is 7 November 2026.
- In the Japanese calendar a year may have its era, as `S53/11/18` or `昭和53年11月18日` do. One of one or two digits without an era is in today's.
- A calendar that writes its months as names, such as the Hebrew or the Chinese, reads them by name only.

`options` are the `Intl.DateTimeFormat` options the date is written with, which give the order of its numbers.

The tokens of a token format:

| Token        | Writes                                         |
| ------------ | ---------------------------------------------- |
| `d`, `dd`    | The day of the month, bare or with two digits. |
| `D`, `DD`    | The weekday's name, short or long.             |
| `m`, `mm`    | The month's number, bare or with two digits.   |
| `M`, `MM`    | The month's name, short or long.               |
| `y`          | The year's last two digits.                    |
| `yy`, `yyyy` | The whole year, in four digits.                |

A letter written twice or more is its long form, so `yy` and `yyyy` write the same year. Text in single quotes is kept as written, and `''` writes a quote. Any other character is kept too. The numbers and names are the locale's calendar's, so `yyyy` is 2569 in `th-TH` and 1405 in `fa-IR`.

## Reading and listing times

| Function                                     | Does                                                              |
| -------------------------------------------- | ----------------------------------------------------------------- |
| `parsePlainTime(text, locale, withSeconds?)` | Reads a typed time, or gives `null`.                              |
| `timeFormatOptions(clock, seconds, locale)`  | The `Intl.DateTimeFormat` options that write a time on a clock.   |
| `listTimes(options)`                         | Lists the times of a day at an interval, or a given set of times. |

`parsePlainTime()` reads shorthand such as `930p` and `14h30`, digits of any script such as
`١٤:٣٠`, the locale's day periods on either side of the numbers, and times the locale decorates. With a day period the hour runs from 0 to 12.

A clock, `TimeClock`, is `'auto'` for the locale's own, `'12h'` or `'24h'`.

`listTimes()` takes:

| Option       | What it is                                                                     |
| ------------ | ------------------------------------------------------------------------------ |
| `interval`   | Minutes between times, or text such as `'15m'` or `'1h30m'`, in whole seconds. |
| `times`      | Times to list in place of every interval, such as opening hours.               |
| `min`, `max` | The earliest and latest time listed.                                           |
| `filter`     | Says which times are allowed. A refused time is listed as disabled.            |
| `format`     | How each time is written, from `timeFormatOptions()`.                          |
| `seconds`    | Whether the values carry seconds.                                              |
| `locale`     | The `DateLocale` the times are written in.                                     |

Each item has the time as `value`, its seconds since midnight as `key`, its `label` in the
locale, and `disabled`. An interval that is no length gives `null`.

## The base of an input

`DateTimeInputBase` is the abstract class the datepicker and timepicker inputs extend. It is the `ControlValueAccessor` and the `Validator` of an `<input>` that holds a date or a time: it parses what is typed, writes the value back as text, and checks the value against `min`, `max` and a filter.

A subclass supplies how its own value is read, written and compared, and the keys of its
validation errors, such as `datepickerMin`.

- Text that is no value is kept in the input for correcting. The form gets `null` and a parse error meanwhile.
- A value the form writes that cannot be read, such as text in another format, is a parse error too.
- On blur the text is rewritten from the value, and blank text is cleared.
- `focus()` focuses the input, and `focusAtEnd()` puts the caret after its text.

It is for building an input of your own kind. An app binds the inputs the styled components
provide.
