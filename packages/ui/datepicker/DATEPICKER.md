# Durusu UI — Datepicker

A datepicker picks a date, a range, several dates, or a date and a time, from a calendar in a panel or by typing. It lives in a `durusu-field`, with a text input and a toggle. The field's input and toggle find the field's `<durusu-datepicker>` with no reference.

```html
<durusu-field>
    <label fieldLabel>Due date</label>
    <durusu-input-group>
        <input durusuInput datepickerInput placeholder="MM/DD/YYYY" [formControl]="due" />
        <durusu-datepicker-toggle inputGroupAddon />
    </durusu-input-group>

    <durusu-datepicker />
    <durusu-hint>We remind you a day before.</durusu-hint>
</durusu-field>
```

```ts
import { DatepickerModule, DateRange } from '@durusu/ui/datepicker';
```

Import `DatepickerModule`, or the standalone parts. The calendar in the panel is the `Calendar` of `@durusu/ui/calendar`. The types a picker's inputs and values speak, `DateRange`, `CalendarValue`, `CalendarView`, `CalendarSelectionMode` and the `dateFilter` and `dateClass` callbacks, are exported from the picker's entry point too, so a picker needs one import. To show a calendar on the page, import `Calendar` from its own entry point: see
[CALENDAR.md](../calendar/CALENDAR.md). The values are `PlainDate`s, `'2025-07-14'`, and a date-time's are `PlainDateTime`s, `'2025-07-14T10:30'`, from `@durusu/base/datetime`. A form may also write a `Date`, or a date-time string, whose day is read where the page is. Names, formats and the typed order follow `DateLocale`.

An `<ng-template calendarDay>` written inside `<durusu-datepicker>` draws the days of its calendar, such as a price under each number, and `dateDescription` says what it shows; both are the calendar's, described in [CALENDAR.md](../calendar/CALENDAR.md). `DatepickerModule` exports the template's directive, `CalendarDay`. A range's panel shows two months, each under its own title, with the previous button before the first and the next button after the last.

## Parts

| Part                                  | Selector                                       | Notes                                                                  |
| ------------------------------------- | ---------------------------------------------- | ---------------------------------------------------------------------- |
| `Datepicker`                          | `<durusu-datepicker>`                          | The panel and its calendar. Renders nothing in place.                  |
| `DatepickerInput`                     | `input[datepickerInput]`                       | One date, several, or a date and a time.                               |
| `DateRangeInput`                      | `<durusu-date-range-input>`                    | A range: a field control holding two inputs.                           |
| `DateRangeStart`, `DateRangeEnd`      | `input[dateRangeStart]`, `input[dateRangeEnd]` | The range's ends, each its own form control.                           |
| `DatepickerToggle`                    | `<durusu-datepicker-toggle>`                   | The calendar button. `[datepickerToggleIcon]` for an icon of your own. |
| `DatepickerActions`                   | `<durusu-datepicker-actions>`                  | An actions bar: a pick waits for Apply.                                |
| `DatepickerApply`, `DatepickerCancel` | `[datepickerApply]`, `[datepickerCancel]`      | Its buttons.                                                           |

Outside a field, name the picker: `<input [datepickerInput]="picker">`, `<durusu-datepicker-toggle [for]="picker">`, `<durusu-datepicker #picker>`.

## `<durusu-datepicker>`

| Input             | Type                               | Default               | Notes                                                |
| ----------------- | ---------------------------------- | --------------------- | ---------------------------------------------------- |
| `startView`       | `'days' \| 'months' \| 'years'`    | `'days'`              | The view each open starts on.                        |
| `startAt`         | `PlainDate \| Date`                | the value, else today | The day it opens on.                                 |
| `months`          | `number`                           | 1, 2 for a range      | Months side by side, or as many as fit.              |
| `presets`         | `DatePreset[]`                     | `[]`                  | Buttons that pick at one press.                      |
| `presentation`    | `'auto' \| 'dropdown' \| 'dialog'` | config → `'auto'`     | `auto` is a dialog under the config's `dialogMedia`. |
| `position`        | `'bottom' \| 'top'`                | config → `'bottom'`   | The side a dropdown opens on. It flips with no room. |
| `align`           | `'start' \| 'end'`                 | config → `'end'`      | The field's edge a dropdown lines up with.           |
| `panelClass`      | `string \| string[]`               | config → none         | Classes on the pane, for scoped theming.             |
| `restoreFocus`    | `boolean`                          | config → `true`       | Focus goes back to the input as the panel closes.    |
| `dateClass`       | `(date) => string \| string[]`     | none                  | The calendar's.                                      |
| `dateDescription` | `(date) => string \| null`         | none                  | The calendar's.                                      |
| `events`          | `(PlainDate \| Date)[]`            | `[]`                  | The calendar's.                                      |
| `timeInterval`    | `number \| string`                 | config → 30           | A date-time's times: minutes, or `'15m'`, `'1h'`.    |
| `times`           | `(PlainTime \| Date)[]`            | none                  | The times to list instead.                           |
| `clock`           | `'auto' \| '12h' \| '24h'`         | config → `'auto'`     | The times' clock.                                    |
| `showSeconds`     | `boolean`                          | config → `false`      | A date-time carries seconds.                         |
| `disabled`        | `boolean`                          | its input's state     | A disabled picker does not open; typing still works. |

| Output          | Emits when                                                                                                      |
| --------------- | --------------------------------------------------------------------------------------------------------------- |
| `openChange`    | Two-way, `[(open)]`: whether the panel is open. An open it refuses, as while disabled, sets it back to `false`. |
| `opened`        | The panel has entered.                                                                                          |
| `closed`        | The panel has left.                                                                                             |
| `monthSelected` | A month is picked in the calendar.                                                                              |
| `yearSelected`  | A year is picked in the calendar.                                                                               |

| Member                          | Notes                      |
| ------------------------------- | -------------------------- |
| `open()`, `close()`, `toggle()` | Opens or closes the panel. |
| `panelOpen()`                   | Whether the panel is open. |

## `input[datepickerInput]`

| Input             | Type                     | Default      | Notes                                                                                                                                    |
| ----------------- | ------------------------ | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `datepickerInput` | `Datepicker`             | its field's  | The picker it opens, outside a field.                                                                                                    |
| `selectionMode`   | `'single' \| 'multiple'` | `'single'`   | Several dates are an array, typed with the `separator`.                                                                                  |
| `withTime`        | `boolean`                | `false`      | A date and a time, with a list of times beside the calendar.                                                                             |
| `min`, `max`      | `PlainDate \| Date`      | none         | Checked as errors, and greyed out in the calendar.                                                                                       |
| `dateFilter`      | `(date) => boolean`      | none         | The same.                                                                                                                                |
| `dateFormat`      | `string`                 | the locale's | Tokens: `d` `dd` day, `m` `mm` month, `M` `MM` its short or long name, `y` a two-digit year, `yyyy` the full year, `D` `DD` the weekday. |
| `separator`       | `string`                 | `', '`       | Between several dates.                                                                                                                   |

| Output       | Emits when                                              |
| ------------ | ------------------------------------------------------- |
| `dateInput`  | The value changes as the user types.                    |
| `dateChange` | The value is committed: a pick, or the text on leaving. |

Several dates that do not fit show, at rest, as the dates that fit and then "+n more" (the `more` label), with every date in the input's title, as a select and chips count theirs. With focus, the input holds every date, to edit. The value never changes.

Text is read as it is typed, in the locale's order ("7/14/2025" in `en-US`, "14/07/2025" in `en-GB`), and written again in full on leaving. It is in the locale's calendar, as the panel is: "۱۴۰۵/۸/۱۶" in `fa-IR` is 7 November 2026, and the value is still `'2026-11-07'`. Token formats count in that calendar too.

## `<durusu-date-range-input>`

```html
<durusu-field>
    <label fieldLabel>Stay</label>
    <durusu-input-group>
        <durusu-date-range-input [formGroup]="stay">
            <input dateRangeStart formControlName="start" placeholder="Check-in" />
            <input dateRangeEnd formControlName="end" placeholder="Check-out" />
        </durusu-date-range-input>
        <durusu-datepicker-toggle inputGroupAddon />
    </durusu-input-group>
    <durusu-datepicker />
</durusu-field>
```

| Input        | Type                | Default     | Notes                                                |
| ------------ | ------------------- | ----------- | ---------------------------------------------------- |
| `picker`     | `Datepicker`        | its field's | The picker it opens, outside a field.                |
| `min`, `max` | `PlainDate \| Date` | none        | For both ends and the calendar.                      |
| `dateFilter` | `(date) => boolean` | none        | The same.                                            |
| `separator`  | `string`            | `'–'`       | Shown between the ends.                              |
| `disabled`   | `boolean`           | `false`     | Both ends, and the picker with them.                 |
| `required`   | `boolean`           | `false`     | Also read from a `required` validator on either end. |
| `showErrors` | `ShowErrors`        | config      | When an invalid range shows its errors.              |

Each end takes `dateFormat`, and emits `dateInput` and `dateChange` for its own day, as `input[datepickerInput]` does. Each input is as wide as the wider of its text and its placeholder. A click in the box focuses the first empty end.

## Validation

| Error key                 | On                       | Payload             |
| ------------------------- | ------------------------ | ------------------- |
| `datepickerParse`         | Text that is no date     | `{ text }`          |
| `datepickerMin`           | A day before `min`       | `{ min, actual }`   |
| `datepickerMax`           | A day after `max`        | `{ max, actual }`   |
| `datepickerFilter`        | A day the filter refuses | `{ actual }`        |
| `dateRangeStartAfterEnd`  | A start after the end    | `{ end, actual }`   |
| `dateRangeEndBeforeStart` | An end before the start  | `{ start, actual }` |

## The panel

As a dropdown, the panel is a pop-up surface, as the select's is: `surface-overlay` with a 1px `outline-subtle` hairline over a subtle `elevation-2`, on `radius-xl`, with 16px padding, 4px from the field. It fades in over 150ms on `easing-enter`, rising 4px, and fades out over 80ms. It lines up with the field's end, under it, and flips above or to the start when there is no room. A click outside, Escape, focus leaving the field, or the picker being disabled closes it.

As a dialog, on a screen narrower than 37.5em (600px, or more with larger text), it is a modal centred over the `scrim`, lifted to `elevation-5`, with 44px days. Tab goes round inside the panel either way.

The panel fits the room it has, and is arranged again as the window changes size. It shows the months that fit side by side, up to `months`. With no room beside the calendar, the presets become a row above it and the times a list under it. What is still too tall scrolls inside the panel, and the actions bar stays in reach.

- **Presets**: small text buttons in a column at the calendar's start, or a row above it, as in a dialog. A preset that is the value is pressed: the primary tint, with primary text. One that holds a day outside `min` and `max`, or one the filter refuses, is disabled. A preset whose value is not the picker's shape is left out, with a warning in development.
- **Times**: a list of option rows at the calendar's end, as tall as it, scrolling at the panel's edge. Under the calendar, the list is `times-height` tall. A day picked first takes the first time; a time picked first takes the calendar's day, or waits for a day where that one cannot be picked.
- **Actions bar**: the buttons you put in it, at the panel's foot over a rule. Apply writes the pick and closes; Cancel and Escape close and leave the value as it was.

A pick closes the panel once it is whole: a date, both ends of a range, or a date and a time. Several dates keep it open.

## Presets

```ts
import { datePresets } from '@durusu/ui/datepicker';

presets = [datePresets.today(), datePresets.inDays(1, 'Tomorrow'), datePresets.nextDays(7)];
rangePresets = [datePresets.lastDays(7), datePresets.thisMonth(), datePresets.lastMonth()];
```

`today`, `yesterday` and `inDays` are days. `lastDays`, `nextDays`, `thisMonth`, `lastMonth` and
`thisYear` are ranges, whose months and years are the locale's calendar's. A preset of your own is
`{ label, value: (locale) => PlainDate | DateRange }`; the function is handed the picker's
`DateLocale`, which it may ignore.

## Keyboard

| Key     | In the input     | In the panel                                                                                                              |
| ------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Alt + ↓ | Opens the panel. |                                                                                                                           |
| Alt + ↑ | Closes it.       |                                                                                                                           |
| Escape  | Closes it.       | Closes it, focus back to the input, the caret after the date. In a range waiting for its end, first lets go of the start. |
| Tab     |                  | Round the panel's stops.                                                                                                  |

The calendar's keys are in [CALENDAR.md](../calendar/CALENDAR.md). In the times list, ↑ ↓ move a row, Home and End go to the ends, and Enter picks. A held Enter or Space picks once.

## Accessibility

The toggle is `aria-haspopup="dialog"`, `aria-expanded`, and `aria-controls` the panel while it is open. The input is `aria-haspopup="dialog"`. The panel is a `dialog` named for what it picks, "Choose a date", "Choose a date range", "Choose dates" or "Choose a date and time", and `aria-modal` as a dialog. A range input is a `group` named by the field's label, and its ends "Start date" and "End date".

## Configuration

```ts
provideDatepickerConfig({ presentation: 'dropdown', timeInterval: '15m' });
provideDatepickerLabels({ toggle: 'Ouvrir le calendrier', panel: 'Choisir une date' });
```

| Option          | Default                                                                    |
| --------------- | -------------------------------------------------------------------------- |
| `closeOnSelect` | `true`                                                                     |
| `restoreFocus`  | `true`                                                                     |
| `presentation`  | `'auto'`                                                                   |
| `dialogMedia`   | `'(max-width: 37.49em), (max-height: 29.99em)'`                            |
| `panelClass`    | none                                                                       |
| `position`      | `'bottom'`                                                                 |
| `align`         | `'end'`                                                                    |
| `inputFormat`   | numeric day, month and year: how an input writes days without `dateFormat` |
| `clock`         | `'auto'`                                                                   |
| `showSeconds`   | `false`                                                                    |
| `timeInterval`  | `30`                                                                       |
| `showErrors`    | the forms config's                                                         |

## Theming

```scss
@use '@durusu/ui' as durusu;

:root {
    @include durusu.datepicker-overrides((panel-border-radius: var(--durusu-sys-radius-lg)));
}
```

The panel is in the overlay, at the end of the page, so its overrides go on `:root` or on the picker's `panelClass`. The calendar in it takes `calendar-overrides()` the same way. An unknown token fails the build.

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

## Files

| File                                                | What it holds                             |
| --------------------------------------------------- | ----------------------------------------- |
| `datepicker.ts`, `.html`, `.scss`                   | The picker and its panel.                 |
| `datepicker-input.ts`                               | The single input.                         |
| `date-range-input.ts`                               | The range input and its ends.             |
| `date-input-base.ts`                                | The base of every date input.             |
| `datepicker-toggle.ts`                              | The toggle.                               |
| `datepicker-actions.ts`                             | The actions bar and its buttons.          |
| `date-presets.ts`                                   | `datePresets`.                            |
| `datepicker-config.ts`                              | The config and labels.                    |
| `datepicker-host.ts`                                | How the parts find each other in a field. |
| `datepicker-errors.ts`                              | Development warnings.                     |
| `_datepicker-tokens.scss`, `_datepicker-theme.scss` | Its tokens and `datepicker-overrides()`.  |
| `datepicker-module.ts`                              | `DatepickerModule`.                       |
| `public-api.ts`, `index.ts`, `ng-package.json`      | The entry point.                          |
