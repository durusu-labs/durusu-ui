# Durusu UI — Mini calendar

`<durusu-mini-calendar>` shows one week as a strip of days, each with its month over its number, between two buttons that turn the week. It picks one day, where a month grid would take too much room: over an agenda, in a booking step, on a dashboard.

```html
<durusu-mini-calendar [(value)]="day" />
<durusu-mini-calendar [(value)]="delivery" [min]="today" [dateFilter]="weekdays" />
```

```ts
import { MiniCalendar } from '@durusu/ui/mini-calendar';
```

Import the standalone `MiniCalendar`, or `MiniCalendarModule`. Its days are `PlainDate`s, `'2026-12-17'`, from `@durusu/base/datetime`: a day with no time and no zone, which a form can send as it is. The names and the week's first day are `DateLocale`'s, and the formats the config's. For a month grid, a range or several days, see the [calendar](../calendar/CALENDAR.md).

The strip is the locale's own. In `fa-IR` it shows Persian months and digits, in `ar-SA` Hijri ones. The value is still a Gregorian plain date.

## `<durusu-mini-calendar>`

| Input            | Type                  | Default               | Notes                                         |
| ---------------- | --------------------- | --------------------- | --------------------------------------------- |
| `value`          | `PlainDate`, two-way  | `null`                | The picked day.                               |
| `startAt`        | `PlainDate \| Date`   | the value, else today | The day whose week it opens on.               |
| `min`, `max`     | `PlainDate \| Date`   | none                  | The first and last days that can be picked.   |
| `dateFilter`     | `(date) => boolean`   | none                  | Days it returns `false` for cannot be picked. |
| `firstDayOfWeek` | `number`, 0 is Sunday | config → the locale's | The weekday the strip starts on.              |
| `disabled`       | `boolean`             | `false`               | Nothing can be picked or paged.               |

| Output            | Payload              | Emits when                                            |
| ----------------- | -------------------- | ----------------------------------------------------- |
| `selectionChange` | `MiniCalendarChange` | The user picks. A value the app writes emits nothing. |

| Member              | Notes                                                              |
| ------------------- | ------------------------------------------------------------------ |
| `activeDate()`      | The day the keys are on.                                           |
| `goTo(date)`        | Shows the week a day is in and makes it active, within the limits. |
| `focusActiveCell()` | Focuses the active day.                                            |

`dateFilter` takes the calendar's `CalendarDateFilter`, exported from this entry point too, so one function serves a strip and a calendar.

### Anatomy

- **Bar**: an outlined, rounded bar around everything.
- **Previous** and **next**: text icon buttons at the bar's ends. Each turns one week, and is off when no day of that week can be picked. Under RTL the sides swap, and the chevrons turn with them.
- **Days**: seven days from the week's first. Each is a button with the short name of its month over the day of the month, so a week that crosses into the next month says so.

The week shown is the active day's. It starts on the value's week, or today's, and a value the app writes brings its week. A pick leaves the week where it is.

The bar is as wide as its seven days. Given a width, the days share it. In a narrow place the days shrink, and the month is written smaller once they are too narrow for it.

### States

| State        | Look                                                                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Today        | A 1px primary ring, primary text.                                                                                                                                  |
| Selected     | A primary fill, `on-primary` text.                                                                                                                                 |
| Hover, press | A state layer at `opacity-hover`, `opacity-press`, over the day's fill.                                                                                            |
| Focus        | A 2px primary ring, 2px out. No state layer.                                                                                                                       |
| Disabled     | `on-surface` at `opacity-disabled-content`. It stays reachable by the keys, and takes no focus on a click. Selected, it is filled at `opacity-disabled-container`. |

## Keyboard

| Key                | Moves                                                                      |
| ------------------ | -------------------------------------------------------------------------- |
| ← →                | A day back or on, into the next week at the ends. They swap right to left. |
| Home, End          | The week's first or last day.                                              |
| Page Up, Page Down | A week back or on, to the same weekday.                                    |
| Enter, Space       | Picks the active day.                                                      |

The days have one tab stop, the active day. Moving does not pick.

## Accessibility

The days are a `grid` of one row, named by the week shown, such as "December 14, 2025 – December 20, 2025". That name is a polite live region, so turning a week says where it went. Each day is a button named in full, such as "Wednesday, December 17, 2025". Today is `aria-current="date"`, and the selected day's cell is `aria-selected`. The labels can be provided in another language with `provideMiniCalendarLabels()`.

## Motion

A new week slides in from the side it was turned to, over 250ms on `easing-move`. The state layer fades over 80ms. Under reduced motion, or with Durusu motion off, nothing slides.

## Configuration

```ts
provideMiniCalendarConfig({ firstDayOfWeek: 1, monthFormat: { month: 'narrow' } });
provideMiniCalendarLabels({ previousWeek: 'Semaine précédente', nextWeek: 'Semaine suivante' });
```

| Option            | Default                                                        |
| ----------------- | -------------------------------------------------------------- |
| `firstDayOfWeek`  | `null`: the locale's                                           |
| `monthFormat`     | `{ month: 'short' }`: the month over a day, "Dec"              |
| `dayLabelFormat`  | the weekday, day, long month and year: a day's accessible name |
| `weekLabelFormat` | the day, long month and year: each end of the week's name      |

| Label          | Default                         |
| -------------- | ------------------------------- |
| `previousWeek` | "Previous week"                 |
| `nextWeek`     | "Next week"                     |
| `weekSpan`     | `(first, last)`: "first – last" |

## Ripple

While the app's ripples are on, a pressed day ripples. They are off by default; see [RIPPLE.md](../ripple/RIPPLE.md).

## Theming

```scss
@use '@durusu/ui' as durusu;

.brand {
    @include durusu.mini-calendar-overrides((
        border-radius: var(--durusu-sys-radius-full),
        day-border-radius: var(--durusu-sys-radius-full),
        selected-background-color: var(--durusu-sys-tertiary),
        selected-text-color: var(--durusu-sys-on-tertiary)
    ));
}
```

An unknown token fails the build. Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

## Files

| File                                                      | What it holds                               |
| --------------------------------------------------------- | ------------------------------------------- |
| `mini-calendar.ts`, `.html`, `.scss`                      | The component.                              |
| `mini-calendar-types.ts`                                  | Its change event.                           |
| `mini-calendar-config.ts`                                 | Its config and labels.                      |
| `_mini-calendar-tokens.scss`, `_mini-calendar-theme.scss` | Its tokens and `mini-calendar-overrides()`. |
| `mini-calendar-module.ts`                                 | `MiniCalendarModule`.                       |
