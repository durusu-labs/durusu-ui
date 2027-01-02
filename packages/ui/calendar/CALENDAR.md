# Durusu UI — Calendar

`<durusu-calendar>` shows a month of days to pick from: one day, a range, or several days. The datepicker opens one in its panel, and it works on its own on the page.

```html
<durusu-calendar [(value)]="day" />
<durusu-calendar selectionMode="range" [(value)]="trip" [min]="today" />
```

```ts
import { Calendar } from '@durusu/ui/calendar';
```

Import the standalone `Calendar` (with `CalendarDay` for a day template), or `CalendarModule`. The calendar is its own entry point, so a page that shows a calendar alone brings in no overlay or form code; the datepicker, in
`@durusu/ui/datepicker`, builds on it. For one week as a strip of days, see the [mini calendar](../mini-calendar/MINI_CALENDAR.md). Its days are `PlainDate`s, `'2025-07-14'`, from `@durusu/base/datetime`: a day with no time and no zone, which a form can send as it is. The names and the order of the week are `DateLocale`'s, and the formats the config's.

The calendar is the locale's own. In `fa-IR` the grid shows Persian months, in `ar-SA` Hijri ones, and with `-u-ca-hebrew` Hebrew ones, with their days numbered in the locale's digits. The months grid has the calendar's 12 or 13 months, the years grid its years, and Page Up and Page Down turn its months. The Buddhist era (`th-TH`) keeps the Gregorian months with its own years. The values are still Gregorian plain dates.

## `<durusu-calendar>`

| Input             | Type                                     | Default                   | Notes                                                                 |
| ----------------- | ---------------------------------------- | ------------------------- | --------------------------------------------------------------------- |
| `value`           | `CalendarValue`, two-way                 | `null`                    | A `PlainDate`, a `DateRange` or an array of days, by `selectionMode`. |
| `selectionMode`   | `'single' \| 'range' \| 'multiple'`      | config → `'single'`       | What a pick makes.                                                    |
| `view`            | `'days' \| 'months' \| 'years'`, two-way | config → `'days'`         | The days grid, the months grid or the years grid.                     |
| `months`          | `number`                                 | config → 1, 2 for a range | Months side by side in the days view.                                 |
| `startAt`         | `PlainDate \| Date`                      | the value, else today     | The day it opens on.                                                  |
| `min`, `max`      | `PlainDate \| Date`                      | none                      | The first and last days that can be picked.                           |
| `dateFilter`      | `(date) => boolean`                      | none                      | Days it returns `false` for cannot be picked.                         |
| `dateClass`       | `(date) => string \| string[]`           | none                      | Classes of your own on days, such as holidays.                        |
| `dateDescription` | `(date) => string \| null`               | none                      | What a day's own content says, read after the day's name.             |
| `events`          | `(PlainDate \| Date)[]`                  | `[]`                      | Days with a dot under them, read after the day's name.                |
| `firstDayOfWeek`  | `number`, 0 is Sunday                    | config → the locale's     | The weekday each row starts on.                                       |
| `weekdayFormat`   | `'narrow' \| 'short' \| 'long'`          | config → `'narrow'`       | How the weekdays above the grid are written.                          |
| `disabled`        | `boolean`                                | `false`                   | Nothing can be picked or paged.                                       |

| Output            | Payload          | Emits when                                             |
| ----------------- | ---------------- | ------------------------------------------------------ |
| `selectionChange` | `CalendarChange` | The user picks. A value the app writes emits nothing.  |
| `monthSelected`   | `PlainDate`      | A month is picked from the months grid: its first day. |
| `yearSelected`    | `PlainDate`      | A year is picked from the years grid: its first day.   |

| Member              | Notes                                                              |
| ------------------- | ------------------------------------------------------------------ |
| `activeDate()`      | The day the keys are on.                                           |
| `goTo(date)`        | Shows the page a day is on and makes it active, within the limits. |
| `focusActiveCell()` | Focuses the active day, month or year.                             |

### Anatomy

- **Header**: start, centre, end. The previous button at the start, the title in the centre, and the next button at the end. The title is a small text button that names the month, the year or the years shown, and has a chevron; the paging buttons are small text icon buttons. They page a month in the days view, a year in the months grid and a page of years in the years grid. Under RTL the sides swap, and the chevrons turn with them.
- **Days**: a grid per month. A row of weekdays, then six weeks, so that the calendar keeps its height from month to month. With one month, the neighbouring months' days fill the first and last weeks, muted. With several, they are left blank, so that no day shows twice.
- **Several months**: no header runs over the months. Each month has its own title row: the previous button sits before the first month's title and the next button after the last month's. Each title opens the months grid for its own month, and the month picked there takes that month's place. The first month's title goes to any month, and the months after it follow it. A later month's title leaves the months before it where they are, so the months can sit apart, such as January beside June; the months and years up to the month before it are disabled there, so the months stay in order. Months set apart page together, and run on from one another again when the keys move into a month between them. A visually hidden live region says where a page turn went.
- **Months**: a grid of the year's months, three to a row, as tall as the days grid. The title names the year.
- **Years**: a grid of 24 years, six rows of four, as tall as the days grid. The pages start on fixed years, so a year is always in the same place; the title names the first and last, such as "2016 – 2039".

In both grids, this month or this year has today's ring, and one that holds a picked day is filled. Those outside `min` and `max` cannot be picked.

The title goes from the days to the months, then to the years, then back to the days. A year picked goes to its months, and a month picked goes to its days, keeping the day of the month.

### States

| State        | Look                                                                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Today        | A 1px primary ring, primary text.                                                                                                                                  |
| Selected     | A primary circle, `on-primary` text.                                                                                                                               |
| In a range   | A band of primary at `opacity-hover`, primary text. Its ends are selected circles, and it takes the days' rounded ends at each week's edges.                       |
| Preview      | While a range waits for its end, a lighter band to the day pointed at, which ends in that day's rounded end, one tint with no state layer.                         |
| Hover, press | A state layer at `opacity-hover`, `opacity-press`, over the day's fill.                                                                                            |
| Focus        | A 2px primary ring, 2px out. No state layer.                                                                                                                       |
| Disabled     | `on-surface` at `opacity-disabled-content`. It stays reachable by the keys, and takes no focus on a click. Selected, it is filled at `opacity-disabled-container`. |
| Outside      | A neighbouring month's day: `on-surface-muted`.                                                                                                                    |

## Days with content of their own

Four parts mark days, and they work together:

| Part                        | What it does                                                         |
| --------------------------- | -------------------------------------------------------------------- |
| `<ng-template calendarDay>` | Draws every day in place of its number: icons, a price, a count.     |
| `dateDescription`           | Says what that content shows, after the day's accessible name.       |
| `dateClass`                 | Puts classes of your own on a day's button, such as a tinted ground. |
| `events`                    | Puts the calendar's own dot under a day, read as "has events".       |

```html
<durusu-calendar selectionMode="range" [(value)]="stay" [dateDescription]="priceText">
    <ng-template calendarDay let-date let-label="label">
        <span>{{ label }}</span>
        <span class="price">{{ price(date) | currency }}</span>
    </ng-template>
</durusu-calendar>
```

```ts
protected readonly priceText: CalendarDateDescription = date => `${this.price(date)} a night`;
```

The template's context is a `CalendarDayContext`:

| Name        | Type        | Notes                                         |
| ----------- | ----------- | --------------------------------------------- |
| `$implicit` | `PlainDate` | The day.                                      |
| `label`     | `string`    | The day of the month, in the locale's digits. |
| `today`     | `boolean`   | The day is today.                             |
| `selected`  | `boolean`   | The day is picked, or is an end of the range. |
| `inRange`   | `boolean`   | The day is between the ends of the range.     |
| `disabled`  | `boolean`   | The day cannot be picked.                     |
| `outside`   | `boolean`   | The day belongs to a neighbouring month.      |

The template is drawn inside the day's button, stacked and centred, `day-gap` apart, and takes the day's text colour, so it stays readable on a selected day. Write the number yourself, from `label`. Keep the content to text, icons and images: the day is a button, so it cannot hold controls of its own.

The day keeps its accessible name, "Monday, July 21, 2025", so the template's content is not read. Whatever it shows that matters goes in `dateDescription`, which is read after the name and the calendar's own notes: "Monday, July 21, 2025, has events, $100 a night".

Days that hold more than a number need room. The `day-height` token makes them taller than they are wide, `day-size` and `column-width` wider, and the range band, the weeks and the months grid follow. `day-border-width` and `day-border-color` draw an edge around every day, and `today-weekday-text-color` colours the weekday name over today's column.

```scss
.billing {
    @include durusu.calendar-overrides((
        day-size: 3.25rem,
        day-height: 3.5rem,
        column-width: 3.5rem,
        day-border-radius: var(--durusu-sys-radius-xl),
        day-border-width: 1px,
        today-weekday-text-color: var(--durusu-sys-primary)
    ));
}
```

## Selection

- **single**: a pick is the value.
- **range**: a pick starts the range, the next one on or after it ends it. A day before the start starts again, so a start picked by mistake is put right with one pick, as does a third pick; Escape lets go of the start. The value is `{ start, end }`, with `end` `null` while it waits, and never ends before it starts. A range shows two months unless `months` says otherwise.
- **multiple**: a pick adds a day, and a second takes it away. The value is the days in order.

## Keyboard

| Key                    | Days grid                                                                                        | Months grid                    | Years grid                    |
| ---------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------ | ----------------------------- |
| ← →                    | A day back or on. They swap right to left.                                                       | A month back or on.            | A year back or on.            |
| ↑ ↓                    | A week back or on.                                                                               | A row of three months.         | A row of four years.          |
| Home, End              | The week's first or last day.                                                                    | The row's first or last month. | The row's first or last year. |
| Page Up, Page Down     | A month back or on, to the same day or the month's last.                                         | A year back or on.             | A page of years back or on.   |
| Shift + Page Up / Down | A year back or on.                                                                               |                                |                               |
| Enter, Space           | Picks the active day.                                                                            | Picks the month.               | Picks the year.               |
| Escape                 | In a range waiting for its end, lets go of the start. Otherwise it goes on to the picker around. |                                |                               |

The days grid has one tab stop, the active day. The arrows move it, and across the months shown.
The months and years grids have one too, the active day's month or year.

## Accessibility

Each month is a `grid` named by its title, and each day a button named in full, such as "Monday, July 14, 2025, start of range". Today is `aria-current="date"`, and a selected day's cell is `aria-selected`. The title is a polite live region, so that turning a page says where it went; with several months, a hidden one names the months shown. The months and the years are each a `grid` of buttons, with this month or this year `aria-current="date"`. The labels can be provided in another language with `provideCalendarLabels()`.

## In a narrow place

The days shrink to the room, and several months stand under one another.

## Motion

A new month slides in from the side it was turned to, over 250ms on `easing-move`. The state layer fades over 80ms. Under reduced motion, or with Durusu motion off, nothing slides.

## Configuration

```ts
provideCalendarConfig({ firstDayOfWeek: 1, weekdayFormat: 'short' });
provideCalendarLabels({ previousMonth: 'Mois précédent', nextMonth: 'Mois suivant' });
```

| Option           | Default                                                        |
| ---------------- | -------------------------------------------------------------- |
| `selectionMode`  | `'single'`                                                     |
| `months`         | `null`: 2 for a range, 1 otherwise                             |
| `startView`      | `'days'`                                                       |
| `firstDayOfWeek` | `null`: the locale's                                           |
| `weekdayFormat`  | `'narrow'`                                                     |
| `titleFormat`    | `{ year: 'numeric', month: 'long' }`: the title, "July 2025"   |
| `dayLabelFormat` | the weekday, day, long month and year: a day's accessible name |

## Ripple

While the app's ripples are on, a pressed day ripples from its middle. They are off by default; see [RIPPLE.md](../ripple/RIPPLE.md). A day that cannot be picked does not ripple. While they are on, the ripple is the press: the part keeps its hover tint rather than darkening as a whole.

## Theming

```scss
@use '@durusu/ui' as durusu;

.brand {
    @include durusu.calendar-overrides((
        day-border-radius: var(--durusu-sys-radius-md),
        selected-background-color: var(--durusu-sys-tertiary),
        selected-text-color: var(--durusu-sys-on-tertiary)
    ));
}
```

An unknown token fails the build. Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

A picker's dialog sets its larger days through `day-size` and `column-width`.

## Files

| File                                            | What it holds                          |
| ----------------------------------------------- | -------------------------------------- |
| `calendar.ts`, `.html`, `.scss`                 | The component.                         |
| `calendar-types.ts`                             | Its value, view and callback types.    |
| `calendar-slots.ts`                             | `CalendarDay`, the day template.       |
| `page-slide.ts`                                 | How a new page slides in.              |
| `calendar-config.ts`                            | Its config and labels.                 |
| `calendar-errors.ts`                            | Development warnings.                  |
| `calendar-module.ts`                            | `CalendarModule`.                      |
| `_calendar-tokens.scss`, `_calendar-theme.scss` | Its tokens and `calendar-overrides()`. |
