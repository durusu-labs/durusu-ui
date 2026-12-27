# Durusu UI — Chips

A chip is a compact element: a tag, a filter, a person, an entry in a field,
a suggestion. Its container decides what it is, and its element decides what
it does. On a `<button>` it acts, and on an `<a>` it goes somewhere.

Something that is only read, such as a status, is not a chip. Use a badge,
`<durusu-badge>`, from `@durusu/ui/badge`.

| Container             | It is                                                       | Its chips are                                                                          | Its value                                            |
| --------------------- | ----------------------------------------------------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `durusu-chip-set`     | a list that shows chips, or a group of button or link chips | list items (removable ones share one tab stop), or buttons and links with one tab stop | none: `(removed)` and `(click)` are yours to act on  |
| `durusu-chip-listbox` | a choice of chips                                           | options the user picks                                                                 | the chip picked, or with `multiple` the chips picked |
| `durusu-chip-grid`    | a field's control                                           | rows, each an entry of the list                                                        | the list: the grid adds and removes entries itself   |
| `durusu-chip-filter`  | a chip that opens a list to choose from                     | —                                                                                      | the choice, or with `multiple` the choices           |
| none                  | a chip on its own                                           | text, a button, a toggle or a link                                                     | a toggle's `[(selected)]`                            |

```ts
import { ChipsModule } from '@durusu/ui/chips';
```

```html
<durusu-field>
    <label fieldLabel>Tags</label>
    <durusu-chip-grid [(value)]="tags">
        @for (tag of tags(); track tag) {
            <durusu-chip [value]="tag" removable>{{ tag }}</durusu-chip>
        }
        <input chipInput placeholder="Add a tag" />
    </durusu-chip-grid>
</durusu-field>
```

`ChipsModule` brings the chip, its slots, the set, the listbox, the grid and
its input, and the filter chip. Each one is standalone too.

## What it is built on

| Part                                                                           | From                                                                                        |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| Arrows, Home, End and typeahead between chips                                  | `KeyManager`, `@durusu/base/a11y`                                                           |
| A listbox's choice: one or several, `maxLength`, select all                    | `ValueSelection`, `@durusu/base/collections` (the select's)                                 |
| A grid's suggestions and a filter chip's list: rows, keys, matching, the panel | `ListOption`, `OptionCursor`, `matches`, `ConnectedPanel` (the select's and the combobox's) |
| Chips from data                                                                | `toOptionRows`, `@durusu/ui/option`                                                         |
| A listbox's and a grid's form: disabled, required, when errors show            | `controlForm`, `@durusu/base/forms`                                                         |
| The grid in a field: its label, hints, errors and focus                        | `BoxedFieldControl`, `@durusu/ui/field`                                                     |
| The grid's input text, caret and placeholder                                   | the field's `duc-input` styles                                                              |
| "Ada removed", as a chip goes                                                  | `LiveAnnouncer`, `@durusu/base/a11y`                                                        |
| Colour roles                                                                   | `color-variants()`, `@durusu/theming`                                                       |
| A chip's entry and exit                                                        | Angular's `animate.enter` and `animate.leave`                                               |

The set, the listbox and the grid share one base, `ChipContainerBase`. It
holds the inputs their chips fall back to, the keyboard, where focus goes
as a chip is removed, and keeping chips back. A chip reaches its container
through the `DURUSU_CHIP_CONTAINER` token, so it pulls in none of their code.

## Parts

### `durusu-chip`, `button[durusuChip]`, `a[durusuChip]`

One component on three elements.

- `durusu-chip` shows, or is picked, removed or held by its container.
- `button[durusuChip]` is an action chip, such as a suggested search. It
  keeps its button's semantics: `type="button"` unless you write another, and
  natively disabled. Bound to `[(selected)]` it is a toggle, said with
  `aria-pressed`, and shows a leading check while selected.
- `a[durusuChip]` goes somewhere. Disabled, it leaves the tab order and
  swallows the click before any handler of yours.

Button and link chips belong on their own or in a set. A listbox picks its
chips and a grid holds entries, so either one warns in development.

```html
<button durusuChip (click)="search('weather')">Weather this weekend</button>
<button durusuChip [(selected)]="liked">Liked <durusu-badge>12</durusu-badge></button>
<a durusuChip href="/topics/wind">#wind</a>
```

| Input        | Type                                | Default                                 |                                                                                                                                                     |
| ------------ | ----------------------------------- | --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `value`      | `unknown`                           | its text                                | What it stands for: a listbox's value takes it, a grid holds it, and `removed` emits it.                                                            |
| `removable`  | `boolean`                           | `false`                                 | Shows a remove button. Delete or Backspace removes it while focused. Not in a listbox, and not on a button or link chip, which can't hold a button. |
| `selected`   | `boolean`                           | unset                                   | Two-way, on a button chip: `[(selected)]` makes it a toggle. Unset, it is a plain button.                                                           |
| `disabled`   | `boolean`                           | `false`                                 | Takes no clicks or keys, and the arrows skip it. A disabled container disables it too.                                                              |
| `appearance` | `'outlined' \| 'tonal' \| 'filled'` | container, then config, then `outlined` |                                                                                                                                                     |
| `color`      | `Color`                             | container, then config, then neutral    |                                                                                                                                                     |
| `editable`   | `boolean`                           | the grid's `editable`                   | In a grid, a double-click, Enter or F2 edits its text.                                                                                              |

| Output           |           |                                                                                                                                  |
| ---------------- | --------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `removed`        | `unknown` | The remove button, Delete or Backspace: take the chip out of your list. Emits its value. In a grid the grid has already done so. |
| `selectedChange` | `boolean` | A toggle chip was pressed.                                                                                                       |

`selected()` is set by its listbox, or is a toggle's own. Methods: `focus()`,
`remove()`, `edit()`. `exportAs: 'durusuChip'`.

Chips have one size. A chip is 28px tall (1.75rem), padded 12px with 16px icons and
`radius-lg` corners; inside a field it is 24px, as tall as the field's line of text.

| Slot               |                                                                                                        |
| ------------------ | ------------------------------------------------------------------------------------------------------ |
| `[chipAvatar]`     | A round picture or initials at the start. Hidden from assistive technology, because the text names it. |
| `[chipIcon]`       | An icon before the label. `chipIcon="end"` puts it after the label, before the remove button.          |
| `durusu-badge`     | A count at the end.                                                                                    |
| `[chipRemoveIcon]` | Your own icon in the remove button, in place of the ✕.                                                 |

A selected chip's check takes the place of the start graphic. An icon's side
is the attribute's static value, read once as the chip is created, so
`chipIcon="end"` works and a binding is a template error.

### Every container: keeping chips back

The set, the listbox and the grid take these.

| Input                             | Type      | Default |                                                                                                                            |
| --------------------------------- | --------- | ------- | -------------------------------------------------------------------------------------------------------------------------- |
| `maxVisible`                      | `number`  | unset   | At most this many chips show, and a "+3 more" button after them shows the rest.                                            |
| `maxRows`                         | `number`  | unset   | At most this many lines of chips show, with the button on the last. It follows the width as it changes.                    |
| `expanded`                        | `boolean` | `false` | Two-way: whether the chips kept back show. The button flips it, says `aria-expanded`, and focuses the first chip it shows. |
| `appearance`, `color`, `disabled` |           |         | Its chips' defaults.                                                                                                       |

The button sits outside the list, whose children are its items: the set and
the listbox draw a list inside their element, which carries the role and the
name. Name it with `aria-label` or `aria-labelledby`, as inputs. Chips kept
back are hidden, and the arrows pass them by. Rendered on the server,
`maxVisible` holds its chips back already; `maxRows` counts lines, so it
applies once the page is in the browser.

### `durusu-chip-set`

`role="list"`; name it with `aria-label`. Removable chips share one tab stop.
Chips that only show text take no focus. Button or link chips make it a
`role="group"` of buttons and links that keep their own roles, with one tab
stop and the arrows between them.

Its chips can come from data, after the ones written in:

| Input                       | Type            |                                               |
| --------------------------- | --------------- | --------------------------------------------- |
| `items`                     | `readonly T[]`  | One chip each.                                |
| `itemLabel`                 | key or function | The text. Unset, the item as text.            |
| `itemValue`, `itemDisabled` | key or function | The chip's value, and whether it is disabled. |
| `removable`                 | `boolean`       | The data's chips are removable.               |

| Output    |     |                                             |
| --------- | --- | ------------------------------------------- |
| `removed` | `T` | A data chip was removed: take the item out. |

`exportAs: 'durusuChipSet'`.

### `durusu-chip-listbox`

`role="listbox"`, `aria-orientation="horizontal"`; name it with `aria-label`.
A picked chip takes the selected colours and a leading check.

| Input                                                     | Type                         | Default                |                                                                                                                                               |
| --------------------------------------------------------- | ---------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `value`                                                   | `V`                          | `null`                 | Two-way. The chip picked, or `null`. With `multiple`, the chips picked, in the order picked. A value that no chip has yet is kept.            |
| `multiple`                                                | `boolean`                    | `false`                | Any number can be picked. Set it once, because the value changes shape.                                                                       |
| `maxLength`                                               | `number`                     | unset                  | With `multiple`, at most this many. The rest are disabled while it holds, and Ctrl+A stops there. A signal form's `maxLength()` rule sets it. |
| `options`, `optionLabel`, `optionValue`, `optionDisabled` |                              |                        | Chips from data, after the ones written in.                                                                                                   |
| `compareWith`                                             | `(first, second) => boolean` | `===`                  | Objects that are fetched again need one, by id.                                                                                               |
| `required`                                                | `boolean`                    | `false`                | Besides the form's. A single listbox keeps its choice: pressing it again does nothing.                                                        |
| `showCheckmark`                                           | `boolean`                    | config, then `true`    | Picked chips show a check.                                                                                                                    |
| `showErrors`                                              | `ShowErrors`                 | config, then `touched` | When an invalid listbox says so, as `aria-invalid`.                                                                                           |
| `errorState`                                              | `boolean`                    | unset                  | Shown as invalid, or not, whatever the form says.                                                                                             |

| Output            |                     |                                                                                                  |
| ----------------- | ------------------- | ------------------------------------------------------------------------------------------------ |
| `selectionChange` | `ChipListboxChange` | The user picked or unpicked a chip: `{ source, selected, value }`. Never for a value written in. |
| `touch`           | `void`              | Focus left it, so a signal form marks it touched.                                                |

Signal, reactive and template-driven forms. `exportAs: 'durusuChipListbox'`.

### `durusu-chip-grid`

A field's control. Its chips are rows of a `role="grid"`, named by the
field's label, and the label is `for` the input. Its chips are the 24px
in-field chips.

| Input                           | Type                         | Default                |                                                                                                                  |
| ------------------------------- | ---------------------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `value`                         | `readonly T[]`               | `[]`                   | Two-way. The entries, in order.                                                                                  |
| `allowDuplicates`               | `boolean`                    | `false`                | An entry already there can be added again.                                                                       |
| `compareWith`                   | `(first, second) => boolean` | `===`                  | Finds duplicates, and the entry a chip removes.                                                                  |
| `required`                      | `boolean`                    | `false`                | Besides the form's.                                                                                              |
| `showErrors`                    | `ShowErrors`                 | config, then `touched` |                                                                                                                  |
| `errorState`                    | `boolean`                    | unset                  | Shown as invalid, or not, whatever the form says.                                                                |
| `editable`                      | `boolean`                    | `false`                | Its chips' text can be edited. A chip's own `editable` wins.                                                     |
| `reorderable`                   | `boolean`                    | `false`                | Its chips can be dragged into another order, or moved with Alt and an arrow.                                     |
| `maxLength`                     | `number`                     | unset                  | At most this many entries. Past it the input adds none, and says so. A signal form's `maxLength()` rule sets it. |
| `entryError`                    | `(value) => string \| null`  | unset                  | What is wrong with an entry. An entry it faults is kept, marked invalid.                                         |
| `aria-label`, `aria-labelledby` | `string`                     | the field's label      | The chips' name.                                                                                                 |

| Output  |        |                                               |
| ------- | ------ | --------------------------------------------- |
| `touch` | `void` | Focus left the grid, its chips and its input. |

`add(value)`, `remove(value)` and `move(value, index)` each say whether they
did it. Also `invalidEntries()`, `atLimit()` and `focus()`.
`exportAs: 'durusuChipGrid'`.

**Editing.** A double-click, Enter or F2 on an editable chip turns it into a
text field holding its text, named "Edit …". Enter keeps the change, Escape
drops it, and focus leaving keeps it if it can. The text goes through the
input's `parse`. If it is refused, or is the same as another entry, it stays
to be mended, with `aria-invalid`. Emptied, the entry goes. The entry is
replaced where it was, and focus goes back to its chip.

**Ordering.** Drag a chip past another and a bar shows where it will land.
Alt with ← or → moves the focused chip one place, as drawn; ↑ and ↓ work too.
"Ada moved to 2 of 4" is announced, and focus stays with the chip.

**Limit and faults.** `maxLength` refuses an entry past it, with `chipEnd`'s
`reason: 'limit'`, and announces "No more than 4.". `entryError` keeps an
entry it faults: its chip takes the danger container and edge, its cell is
`aria-invalid` and described by the fault, and adding one announces it. To a
reactive or template-driven form, the grid is a validator: `chipEntries`
(`[{ value, error }]`), and `maxEntries` (`{ max, actual }`) for a list
written in past `maxLength`. With no form, a faulted entry makes the grid show as
invalid. For a signal form, put the same check in a `validate()` rule on the
list.

A reactive form's `Validators.required` and `maxLength(n)` work on the list
as on any array. To a signal form an empty list is still a value: its
`required` rule marks the field, and `minLength(path, 1)` refuses an empty
list. Its `maxLength(path, n)` rule sets the grid's `maxLength`, so the input
stops at it.

### `input[chipInput]`

Goes inside a grid. Outside one, it throws an error that says so.

| Input                                | Type                 | Default                   |                                                                                                                                                            |
| ------------------------------------ | -------------------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `separators`                         | `readonly string[]`  | config, then `['Enter']`  | Keys, by `KeyboardEvent.key`, that end an entry. A one-character separator splits pasted text too.                                                         |
| `addOnBlur`                          | `boolean`            | config, then `false`      | What is left typed becomes an entry as focus leaves.                                                                                                       |
| `parse`                              | `(text) => unknown`  | the text                  | Makes the entry, such as an object or a normalised address. `null` refuses it, and the text stays to be mended. An edited chip's text goes through it too. |
| `id`                                 | `string`             | generated                 | The field's label is `for` it.                                                                                                                             |
| `suggestions`                        | `readonly unknown[]` | unset                     | Entries to suggest. The input becomes a combobox of them.                                                                                                  |
| `suggestionLabel`, `suggestionValue` | key or function      | the suggestion            | A suggestion's text, and the entry it adds.                                                                                                                |
| `suggestionFilter`                   | `OptionFilter`       | config, then `'contains'` | How suggestions match what is typed.                                                                                                                       |

| Output    |                |                                                                                                                                                                      |
| --------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `chipEnd` | `ChipInputEnd` | Each entry typed, pasted or picked: `{ text, value, added, reason, input }`. When it was not added, `reason` is `'parse'`, `'duplicate'`, `'limit'` or `'disabled'`. |

`focus()`, `clear()`. `exportAs: 'chipInput'`.

The input is on a line of its own under the chips. Set the `input-min-width`
token to a length, such as `8rem`, and it sits beside the last chip while its
line has that much room.

**Pasting.** Text with a line break or a one-character separator in it
becomes one entry a piece, joined to what is typed at the caret: `lm; news`
pasted after a typed `fi` adds "film" and "news". Entries refused stay in the
input. Text with neither is pasted as into any input.

**Suggestions.** Typing filters them, leaving out the entries the grid holds
unless `allowDuplicates` is set. ↓ opens the list, and ↑ opens it on its last
row. The input is `role="combobox"` with `aria-expanded`, `aria-controls` on
the list, and the active row as its `aria-activedescendant`, so focus never
leaves it. Enter adds the active row and empties the input. With no row
active, Enter adds what is typed. Escape closes the list and goes no further.
The list is the select's panel, with the typed text marked in each row.

**With an autocomplete.** For suggestions you filter or fetch yourself, or
rows of your own, put `[autocompleteTriggerFor]` from `@durusu/ui/autocomplete`
on the input instead of `suggestions`. A suggestion taken is added as a chip,
with `chipEnd` as for any entry, and the input empties. Enter adds the
suggestion arrowed to; with none, what is typed, as usual. Leaving out the
entries the grid holds is yours, as the filter is.

```html
<durusu-chip-grid [formControl]="reviewers">
  @for (name of reviewers.value; track name) {
  <durusu-chip [value]="name" removable>{{ name }}</durusu-chip>
  }
  <input #typed chipInput [autocompleteTriggerFor]="people" (input)="query.set(typed.value)" />
</durusu-chip-grid>
<durusu-autocomplete #people>
  @for (person of matches(); track person.id) {
  <durusu-option [value]="person.name">{{ person.name }}</durusu-option>
  }
</durusu-autocomplete>
```

`DURUSU_CHIP_INPUT` provides the input to the other directives on its element,
which is how the autocomplete reaches it.

### `durusu-chip-filter`

A chip in a filter bar that opens a list. It reads "Status" with a chevron,
then "Status: Open" in the selected colours once something is chosen.

```html
<durusu-chip-filter label="Status" [options]="statuses" [(value)]="status" />
<durusu-chip-filter label="Assignee" multiple [options]="people" optionLabel="name" optionValue="id" [(value)]="assignees" />
```

| Input                                                     | Type                         | Default  |                                                         |
| --------------------------------------------------------- | ---------------------------- | -------- | ------------------------------------------------------- |
| `label`                                                   | `string`                     | required | What it filters. Its value follows it once chosen.      |
| `options`, `optionLabel`, `optionValue`, `optionDisabled` |                              |          | The choices, as the listbox's.                          |
| `multiple`                                                | `boolean`                    | `false`  | Any number can be chosen.                               |
| `value`                                                   | `V`                          | `null`   | Two-way. With `multiple`, an array in the list's order. |
| `compareWith`                                             | `(first, second) => boolean` | `===`    |                                                         |
| `disabled`                                                | `boolean`                    | `false`  | A form's disabled state too.                            |
| `appearance`, `color`                                     |                              | config   | The chip's.                                             |

| Output            |     |                            |
| ----------------- | --- | -------------------------- |
| `selectionChange` | `V` | The user chose or cleared. |

`open()`, `close()`, `toggle()`, `focus()`. `exportAs: 'durusuChipFilter'`.

It is a button that opens a listbox: `aria-haspopup="listbox"`,
`aria-expanded` and `aria-controls`. A click, ↓ or ↑ opens it, with focus on
the choice or the first row. The arrows, Home, End and typing move, and Enter
or Space picks. A single choice closes as it is picked; a multiple one stays
open. A Clear button under the list takes the choice back. Escape and Tab
close it, and focus comes back to the chip. Several choices read
"Ada Lovelace +1 more", worded by the `filterValue` label. Works with reactive,
template-driven and signal forms, which it tells it was touched once focus
leaves the chip with its list closed. Inside a chip set it is a tab stop of
its own, apart from the set's chips.

## Keyboard

| Where                            | Key                           |                                                                                                              |
| -------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------ |
| A set, a listbox                 | Tab                           | In and out, as one stop. A listbox's stop is its picked chip, else the first.                                |
|                                  | ←, →, ↑, ↓                    | The next or previous chip, wrapping at the ends, past disabled chips. As drawn: right to left swaps ← and →. |
|                                  | Home, End                     | The first, the last.                                                                                         |
|                                  | a letter                      | A listbox's chip by its text.                                                                                |
| A listbox                        | Space, Enter                  | Pick or unpick.                                                                                              |
|                                  | Ctrl+A, ⌘A                    | With `multiple`, all or none. A disabled chip's choice stands.                                               |
| A button or link chip            | Enter, Space                  | Its own: a button's press, a toggle's flip, a link's Enter.                                                  |
| A removable chip                 | Delete                        | Remove it. Focus goes to the next chip, else the previous one.                                               |
|                                  | Backspace                     | Remove it. Focus goes to the previous chip, else the next. Held down, it removes one.                        |
| A grid's input                   | a separator                   | End the entry. A `,` alone types nothing; Enter alone is the form's.                                         |
|                                  | Backspace, with nothing typed | Into the chips, at the last.                                                                                 |
|                                  | ←, at the start               | The same.                                                                                                    |
| A grid's chip                    | ←, →, Home, End               | Between chips, without wrapping. → past the last goes to the input.                                          |
|                                  | Enter, F2                     | Edit its text, when editable.                                                                                |
|                                  | Alt+←, Alt+→                  | Move it one place, when reorderable. Alt+↑ and Alt+↓ too.                                                    |
|                                  | Tab                           | Out of the grid: chips are never a stop of their own.                                                        |
| An edited chip's field           | Enter                         | Keep the change.                                                                                             |
|                                  | Escape                        | Drop it.                                                                                                     |
| A grid's input, with suggestions | ↓, ↑                          | Open the list, and move in it.                                                                               |
|                                  | Enter                         | Add the active row, or with none active, what is typed.                                                      |
|                                  | Escape                        | Close the list.                                                                                              |
| A filter chip                    | Enter, Space, ↓, ↑            | Open the list.                                                                                               |
| Its list                         | ↑, ↓, Home, End, a letter     | Move.                                                                                                        |
|                                  | Enter, Space                  | Pick.                                                                                                        |
|                                  | Escape, Tab                   | Close, with focus back on the chip.                                                                          |

When the last chip in a grid is removed, focus goes back to the input. A chip
whose `removed` handler keeps it keeps focus.

## Motion

A chip that is added grows in, and a chip that is removed fades and shrinks,
both in 150ms. The chips after it close the gap on `easing-move`.
With reduced motion, or with animations off, chips come and go at once.

## Configuration

```ts
providers: [
    provideChipsConfig({ appearance: 'tonal', separators: ['Enter', ','] }),
    provideChipsLabels({ remove: (label) => `Retirer ${label}` })
];
```

| Config             | Default      |                                                          |
| ------------------ | ------------ | -------------------------------------------------------- |
| `appearance`       | `'outlined'` |                                                          |
| `color`            | `undefined`  | Neutral.                                                 |
| `showCheckmark`    | `true`       | Selected chips, picked or toggled, show a leading check. |
| `separators`       | `['Enter']`  |                                                          |
| `addOnBlur`        | `false`      |                                                          |
| `showErrors`       | `'touched'`  |                                                          |
| `suggestionFilter` | `'contains'` |                                                          |

| Label         | Default                                                                             |
| ------------- | ----------------------------------------------------------------------------------- |
| `remove`      | `` (label) => `Remove ${label}` ``: a remove button's name                          |
| `removed`     | `` (label) => `${label} removed` ``: announced as a chip goes                       |
| `more`        | `` (count) => `+${count} more` ``: the button that shows the chips kept back        |
| `less`        | `'Show less'`: the same button, once they show                                      |
| `edit`        | `` (label) => `Edit ${label}` ``: an edited chip's field                            |
| `moved`       | `` (label, position, total) => `${label} moved to ${position} of ${total}` ``       |
| `limit`       | `` (max) => `No more than ${max}.` ``                                               |
| `invalid`     | `` (label, error) => `${label}: ${error}` ``: announced as a faulted entry is added |
| `filterValue` | the first label, then `+n more` for the rest: what a filter chip says it is set to  |
| `clear`       | `'Clear'`: a filter chip's button                                                   |

## Theming

Overrides apply to the subtree they are written in. A grid's suggestions and
a filter chip's list are in the overlay, so theme their `panel-` tokens at
the root.

```scss
.brand-chips {
    @include durusu.chip-overrides((
        border-radius: durusu.token(radius-sm),
        selected-background-color: durusu.token(tertiary-container)
    ));
}
```

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

The stylesheet bakes neutral:

- `outlined` is `surface` with `on-surface` text and an `outline-subtle` edge, lighter than an outlined button's `outline`.
- `tonal` is `surface-subtle` with `on-surface` text.
- `filled` is `surface-inverse` with `on-surface-inverse` text.
- Selected is `primary-container` with `on-primary-container`, a leading
  check and no edge. A selected tonal chip takes `primary` with `on-primary`.

Each colour role is a `.duc-chip--{role}` modifier that points those pairs at
the role: outlined text in the role, tonal in its container pair, filled in
its solid pair. Hover, focus and press lay a state layer in the content's
colour at `opacity-hover` (hover and focus) and `opacity-press`. Focus shows a
2px `primary` ring. Disabled is `on-surface` at `opacity-disabled-content`, with
the edge at `opacity-disabled-container`. Focus and disabled are the same in every
role.
