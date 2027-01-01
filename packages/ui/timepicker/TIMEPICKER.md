# Durusu UI — Timepicker

A timepicker picks a time of day from a list of times, or by typing. It lives in a `durusu-field`, with a text input and a clock toggle. The field's input and toggle find the field's `<durusu-timepicker>` with no reference.

```html
<durusu-field>
    <label fieldLabel>Start time</label>
    <durusu-input-group>
        <input durusuInput timepickerInput placeholder="9:30 AM" [formControl]="start" />
        <durusu-timepicker-toggle inputGroupAddon />
    </durusu-input-group>

    <durusu-timepicker interval="15m" />
</durusu-field>
```

```ts
import { TimepickerModule } from '@durusu/ui/timepicker';
```

Import `TimepickerModule`, or the standalone parts. The values are `PlainTime`s from `@durusu/base/datetime`: `'14:30'`, or `'14:30:15'` with seconds. No day and no time zone. A form may also write a plain date-time, whose time is taken, or a `Date`, read for its time of day where the page is. The clock and the words for AM and PM follow `DateLocale`. The list is built by `listTimes()` from `@durusu/base/datetime`, as the datepicker's date-time list is, and its rows are the option's, as the select's and the autocomplete's are.

## Parts

| Part               | Selector                     | Notes                                                               |
| ------------------ | ---------------------------- | ------------------------------------------------------------------- |
| `Timepicker`       | `<durusu-timepicker>`        | The list of times. Renders nothing in place.                        |
| `TimepickerInput`  | `input[timepickerInput]`     | The time, typed or picked. The form's value accessor and validator. |
| `TimepickerToggle` | `<durusu-timepicker-toggle>` | The clock button. `[timepickerToggleIcon]` for an icon of your own. |

Outside a field, name the picker: `<input [timepickerInput]="picker">`, `<durusu-timepicker-toggle [for]="picker">`, `<durusu-timepicker #picker>`.

## `<durusu-timepicker>`

| Input         | Type                       | Default             | Notes                                                                                     |
| ------------- | -------------------------- | ------------------- | ----------------------------------------------------------------------------------------- |
| `interval`    | `number \| string`         | config → `30`       | Between the times listed: minutes, or `'15m'`, `'1h'`, `'1h30m'`, `'90s'`. From midnight. |
| `times`       | `(PlainTime \| Date)[]`    | none                | The times to list instead, such as free slots. Sorted, each once.                         |
| `clock`       | `'auto' \| '12h' \| '24h'` | config → `'auto'`   | The clock times are written, typed and listed on. `auto` is the locale's.                 |
| `showSeconds` | `boolean`                  | config → `false`    | Seconds written, typed and listed.                                                        |
| `position`    | `'bottom' \| 'top'`        | config → `'bottom'` | The side the list opens on. It flips with no room.                                        |
| `align`       | `'start' \| 'end'`         | config → `'end'`    | The field's edge a list wider than the field lines up with.                               |
| `panelClass`  | `string \| string[]`       | config → none       | Classes on the pane, for scoped theming.                                                  |
| `disabled`    | `boolean`                  | its input's state   | A disabled picker does not open; typing still works.                                      |
| `aria-label`  | `string`                   | the field's label   | The list's name. Outside a field, the labels' `panel`.                                    |

| Output         | Emits                                                                                                          |
| -------------- | -------------------------------------------------------------------------------------------------------------- |
| `timeSelected` | A time picked in the list.                                                                                     |
| `openChange`   | Two-way, `[(open)]`: whether the list is open. An open it refuses, as while disabled, sets it back to `false`. |
| `opened`       | Once the list has entered.                                                                                     |
| `closed`       | Once the list has left.                                                                                        |

| Member                          | Notes                                               |
| ------------------------------- | --------------------------------------------------- |
| `open()`, `close()`, `toggle()` | Opens or closes the list. Focus stays in the input. |
| `panelOpen()`                   | Whether the list is open.                           |

An interval that is no length warns in development, and the config's is used.

## `input[timepickerInput]`

| Input             | Type                           | Default     | Notes                                                                                                                                 |
| ----------------- | ------------------------------ | ----------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `timepickerInput` | `Timepicker \| ''`             | its field's | The picker it opens.                                                                                                                  |
| `min`, `max`      | `PlainTime \| Date \| null`    | `null`      | The first and last time allowed, by the time of day. The list starts and ends there. A signal form's `min` and `max` rules land here. |
| `timeFilter`      | `(time: PlainTime) => boolean` | `null`      | Which times are allowed within the limits, such as times not booked. Refused ones are listed faded.                                   |

| Output       | Emits                                                          |
| ------------ | -------------------------------------------------------------- |
| `timeInput`  | The time, or `null`, at each keystroke that changes it.        |
| `timeChange` | The time, when it changes for good: picked, or typed and left. |

`time()` is the time held, a signal. `exportAs: 'timepickerInput'`.

### Typing

Times are read as people write them, and written back as the locale writes them, on the picker's clock, as the input is left. Text that is no time stays as it is typed, to be corrected.

| Typed                                 | Read                         |
| ------------------------------------- | ---------------------------- |
| `9`, `9a`, `930`, `9:30`, `9.30`      | 9:00 or 9:30, in the morning |
| `9:30 PM`, `9:30pm`, `930p`, `9 p.m.` | 21:30                        |
| `21:30`, `2130`, `14h30`              | 21:30, 14:30                 |
| `12a`, `12p`                          | 00:00, 12:00                 |
| `오후 9:30`, `午後9:30`               | 21:30, in that locale        |
| `9:30:15`                             | with seconds                 |

## Validation

| Error                            | When                              |
| -------------------------------- | --------------------------------- |
| `timepickerParse: { text }`      | The text is no time.              |
| `timepickerMin: { min, actual }` | Before `min`, by the time of day. |
| `timepickerMax: { max, actual }` | After `max`.                      |
| `timepickerFilter: { actual }`   | Refused by the filter.            |

With `durusuInput`, in a field, the field shows them.

## The list

- It opens on a click in the input (`openOnClick`), the toggle, Alt+Down Arrow, or Down and Up Arrow. Focus never leaves the input, and a press in the list or on the toggle keeps it there.
- The time held is checked, active and in the middle of the list. With none, the list shows the time it is now.
- As you type, a time listed is marked and the list scrolls to it; one not listed, to the nearest.
- A pick, by a click or Enter, writes the time, closes the list, and puts the caret after it.
- A time the filter refuses is faded and the arrows pass over it. With no time left between the limits, the list says "No times available".
- It is as wide as the field, and at least 128px, 2px from it. Where it opened, above or below, it stays as the page scrolls. A click outside, or focus going to another control, closes it; a click in the field does not.
- Its digits are tabular, so the times line up down the list.

## Keyboard

| Key                          |                                                                                                                                      |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Down Arrow, Up Arrow         | Closed: open on the time held, or the next or the one before. Open: the next or the one before, round midnight, passing faded times. |
| Alt+Down Arrow, Alt+Up Arrow | Open as it is; close.                                                                                                                |
| Page Down, Page Up           | Four times on or back, stopping at the ends.                                                                                         |
| Enter                        | Pick the time the arrows chose. With none chosen, what is typed stands, and the list closes. Closed, Enter is the form's.            |
| Escape                       | Close, and go no further: not to a dialog the field is in.                                                                           |
| Tab                          | Close; what is typed stands, and focus goes on.                                                                                      |
| Home, End, Space, characters | The input's text.                                                                                                                    |

## Accessibility

It is the ARIA combobox. The input is a `combobox` with `aria-haspopup="listbox"`, `aria-expanded`, `aria-controls` the list while it is open, and the active time as its `aria-activedescendant`. The list is a `listbox`, named by the field's label, or "Times" outside a field; its rows are `option`s, and a faded one is `aria-disabled`. The toggle is
`aria-haspopup="listbox"` and `aria-expanded`, and controls the list too. The empty list's message is a `status`.

## Configuration

```ts
provideTimepickerConfig({ clock: '24h', interval: '15m' });
provideTimepickerLabels({ toggle: 'Ouvrir la liste des heures', panel: 'Heures' });
```

| Option        | Default    |                                          |
| ------------- | ---------- | ---------------------------------------- |
| `clock`       | `'auto'`   | The locale's clock, or `'12h'`, `'24h'`. |
| `interval`    | `30`       | Minutes, or `'15m'`, `'1h'`…             |
| `showSeconds` | `false`    |                                          |
| `openOnClick` | `true`     | A click in the input opens the list.     |
| `panelClass`  | none       | On every timepicker's pane.              |
| `position`    | `'bottom'` |                                          |
| `align`       | `'end'`    | The toggle's edge.                       |

| Label    | Default                                            |
| -------- | -------------------------------------------------- |
| `toggle` | Open time list                                     |
| `panel`  | Times: the list's name when the field has no label |
| `empty`  | No times available                                 |

## Theming

```scss
@use '@durusu/ui' as durusu;

:root {
    @include durusu.timepicker-overrides((panel-border-radius: var(--durusu-sys-radius-lg)));
}
```

The list is in the overlay, at the end of the page, so its overrides go on `:root` or on the picker's `panelClass`. Its rows are the option's, themed with `option-overrides()` the same way. The token names are the select's and the autocomplete's, so a theme reads the same in all three. An unknown token fails the build.

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

The list scrolls natively, with a thin scrollbar in the system's colours.

## Files

| File                                                | What it holds                             |
| --------------------------------------------------- | ----------------------------------------- |
| `timepicker.ts`, `.html`, `.scss`                   | The picker and its list.                  |
| `timepicker-input.ts`                               | The input.                                |
| `timepicker-toggle.ts`                              | The toggle.                               |
| `timepicker-config.ts`                              | The config and labels.                    |
| `timepicker-host.ts`                                | How the parts find each other in a field. |
| `_timepicker-tokens.scss`, `_timepicker-theme.scss` | Its tokens and `timepicker-overrides()`.  |
| `timepicker-module.ts`                              | `TimepickerModule`.                       |
| `public-api.ts`, `index.ts`, `ng-package.json`      | The entry point.                          |

The library's `_index.scss` forwards the theme: `@forward 'ui/timepicker/timepicker-theme' as timepicker-*;`.
