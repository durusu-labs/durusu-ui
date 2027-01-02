# Listbox

A list of options that stays on the page, for one choice or several. Its rows are `durusu-option`s, written inside it or drawn from `options`. It is a form control of any kind, and a field's.

Use it when the choices deserve to stay in view: three to about eight rows. For a choice among others in a form, where room is short, use `durusu-select`; for a long list found by typing, use `durusu-combobox`.

```ts
import { ListboxModule } from '@durusu/ui/listbox';
```

```html
<durusu-listbox aria-label="Plan" [(value)]="plan">
    <durusu-option value="free">Free</durusu-option>
    <durusu-option value="team">Team</durusu-option>
</durusu-listbox>
```

`ListboxModule` brings `durusu-listbox`, its templates `listboxOption` and `listboxEmpty`, and `durusu-option` and `durusu-optgroup`. Each is standalone too. The listbox's `exportAs` is `durusuListbox`.

## Anatomy

| Part           |                                                                                                                  |
| -------------- | ---------------------------------------------------------------------------------------------------------------- |
| Box            | The host: `surface`, an `outline` edge, `radius-lg`, 4px padding, `14rem` wide, at most `18rem` tall. No shadow. |
| Select-all box | Optional, above the rows, parted from them by an `outline-subtle` hairline.                                      |
| Rows           | `durusu-option`s, with their tokens, check, box and states.                                                      |
| Group label    | `durusu-optgroup`'s heading.                                                                                     |
| Status line    | In place of the rows while loading, or with none.                                                                |

## Rows

**Written inside.** Write `durusu-option`s, in `durusu-optgroup`s or not, with any content.

```html
<durusu-listbox aria-label="Plan" [(value)]="plan">
    @for (plan of plans; track plan.id) {
        <durusu-option [value]="plan.id">{{ plan.name }}</durusu-option>
    }
</durusu-listbox>
```

**From data.** `options` is an array of anything. The accessors read each item, each a key, such as `'name'`, or a function, such as `(country) => country.name`:

| Accessor            | What it reads                                                     | Default           |
| ------------------- | ----------------------------------------------------------------- | ----------------- |
| `optionLabel`       | What the row shows and typeahead matches.                         | The item as text. |
| `optionValue`       | What choosing the row chooses.                                    | The item itself.  |
| `optionDisabled`    | Whether the row cannot be chosen.                                 | None disabled.    |
| `optionDescription` | A second line under the label, such as an email address.          | None.             |
| `groupBy`           | The heading the row goes under, in the order headings first come. | No headings.      |

**A row of your own**, for rows drawn from data:

```html
<durusu-listbox [options]="people" optionLabel="name" aria-label="Assignee" [(value)]="assignee">
    <ng-template listboxOption [listboxOptionOf]="people" let-person let-selected="selected">
        <app-avatar [person]="person" /> {{ person.name }}
    </ng-template>
</durusu-listbox>
```

The template fills the option, which keeps its role, its box or check, its states and its keys. It is given `$implicit`, the item, and `label`, `selected` and `disabled`. Under `strictTemplates`, `[listboxOptionOf]` types `let-person` as one of the items. It changes nothing at run time.

**Objects as values.** Give `compareWith` to match values by ID, because an object fetched again from a server is a new object.

**Disabled rows** are passed over by the keys, and never chosen.

**A "None" row.** An option with no value, or `[value]="null"`, shows as chosen in a single listbox while nothing else is. Choosing it clears the choice.

## One, or several

**One** is the default: the value is one value, and the chosen row shows the option's primary tint and a check at its end.

A single listbox chooses the row the keys reach, as a mail app's message list opens a message. Where choosing costs something, such as a request, set `[selectionFollowsFocus]="false"`: the keys then only move, and Space or Enter chooses. The config sets it for every listbox.

**`multiple`** makes the value an array, in the rows' order:

- each row shows a box, and a chosen row takes the primary colour on its label, with no tint;
- a click or Space toggles a row;
- Shift with the arrows, Space or a click chooses the range from the last row chosen on its own.

**`showSelectAll`** puts a "Select all" box above the rows. It chooses every row that can be chosen, or none, and is mixed while some are chosen. Disabled rows are left as they are. Ctrl or ⌘ with A does the same from the list.

**`maxLength`** sets the most a multiple listbox can hold. Once it is reached, the other rows are disabled until one is taken out, and reaching it is announced. They stay reachable by the keys, so that they can be read. A range is cut to the limit. With a limit, no select-all box is drawn, and Ctrl+A does nothing. A signal form's `maxLength()` rule sets it.

## Loading and empty

- **`loading`** shows a status line under the rows and sets `aria-busy`.
- **With no rows**, the list itself is the tab stop, and its status line, the labels' `empty`, describes it.
- **`listboxEmpty`** replaces those words:

```html
<ng-template listboxEmpty>No one is on this team yet.</ng-template>
```

## Keyboard

As the ARIA listbox. The rows take focus themselves, so the list is one tab stop.

| Key                            |                                                                                    |
| ------------------------------ | ---------------------------------------------------------------------------------- |
| Tab                            | Into the list: on the first chosen row, else the row last reached, else the first. |
| ↓, ↑                           | The next or previous row that is not disabled. A single listbox chooses it.        |
| Home, End                      | The first or last row.                                                             |
| Typing                         | The next row whose label starts with what is typed.                                |
| Space, Enter                   | Choose the row; in a multiple listbox, toggle it.                                  |
| Shift + ↓, ↑, Home, End        | Multiple: choose the range from the last row chosen on its own.                    |
| Shift + Space, Shift + a click | Multiple: choose the range to this row.                                            |
| Ctrl + Shift + Home, End       | Multiple: choose the range to the first or last row.                               |
| Ctrl or ⌘ + A                  | Multiple, with no limit: choose every row, or none.                                |

## API

| Input                                                                          |                                                          | Default             |
| ------------------------------------------------------------------------------ | -------------------------------------------------------- | ------------------- |
| `options`                                                                      | The items; `null` for the rows written inside.           | `null`              |
| `optionLabel`, `optionValue`, `optionDisabled`, `optionDescription`, `groupBy` | A key or a function.                                     | `null`              |
| `value`                                                                        | The choice; an array with `multiple`. Two-way.           | `null`              |
| `multiple`                                                                     | Several values.                                          | `false`             |
| `showSelectAll`                                                                | A "Select all" box above the rows of a multiple listbox. | `false`             |
| `maxLength`                                                                    | Most values a multiple listbox holds.                    | none                |
| `selectionFollowsFocus`                                                        | A single listbox chooses the row the keys reach.         | config, `true`      |
| `loading`                                                                      | A status line, and `aria-busy`.                          | `false`             |
| `compareWith`                                                                  | Whether two values are the same choice.                  | `===`               |
| `disabled`, `required`                                                         | When no form says.                                       | `false`             |
| `showErrors`                                                                   | When errors show.                                        | config, `'touched'` |
| `aria-label`, `aria-labelledby`, `aria-describedby`                            | Its name and description, outside a field or besides it. |                     |
| `id`                                                                           | The list's ID.                                           | generated           |

| Output            |                                                                                                                                          |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `selectionChange` | `ListboxChange`, `{ source, value }`, when the user chooses, removes or clears. A value written by a form or by `[value]` does not emit. |

| Member                                         |                                                           |
| ---------------------------------------------- | --------------------------------------------------------- |
| `focus(options?)`                              | Focuses the tab-stop row, or the list when it has none.   |
| `selectAll()`                                  | Chooses every row that can be chosen, up to `maxLength`.  |
| `clear()`                                      | Clears the choice.                                        |
| `optionList()`, `selected()`, `activeOption()` | The rows, the chosen rows and the active row, as signals. |
| `focused()`, `disabled()`, `errorState()`      | Its state.                                                |

## Forms

It is a value accessor and a field control, so it works with a signal form's `[formField]`, `formControlName` or `[formControl]`, `ngModel`, or `[(value)]` alone. It is touched once focus leaves it. `Validators.required` treats an empty array as missing, so a multiple listbox can be required too.

**In a field**, the listbox keeps its own frame, as wide as the field. The field's label names the list by `aria-labelledby`, and its hints and errors describe the list.

```html
<durusu-field>
    <label fieldLabel>Delivery window</label>
    <durusu-listbox [formField]="form.window">…</durusu-listbox>
    <durusu-error>Choose when to deliver.</durusu-error>
</durusu-field>
```

## States

- **Focus.** While the keyboard is in the rows, the active row takes the option's focus layer, and the box takes a 2px `primary` ring, 2px outside it.
- **Invalid.** A 2px `danger` edge, drawn inward, so nothing moves, and the field's message.
- **Disabled.** The edge is `on-surface` at `opacity-disabled-container`, every row fades, there is no tab stop, and nothing can be chosen.

## Accessibility

- The list is `role="listbox"`, `aria-orientation="vertical"`, and `aria-multiselectable` with `multiple`. It carries `aria-required`, `aria-invalid`, `aria-disabled` and `aria-busy` as they apply. Headings are `group`s named by their label.
- The rows take focus, roving, so `aria-selected` is each row's chosen state.
- Name it with `aria-label`, `aria-labelledby`, or a field's label. The host carries none of these: they go to the list. In development, a listbox with no name warns.
- Reaching `maxLength` is announced through the live announcer.
- In forced colours, the edge is `CanvasText`, `GrayText` while disabled, and the ring `Highlight`.

## Configuration

```ts
providers: [
    provideListboxConfig({ selectionFollowsFocus: false }),
    provideListboxLabels({ empty: 'Aucune option', selectAll: 'Tout sélectionner' })
];
```

| Config, `provideListboxConfig()` | Default     |
| -------------------------------- | ----------- |
| `selectionFollowsFocus`          | `true`      |
| `showErrors`                     | `'touched'` |

| Labels, `provideListboxLabels()` | Default                                    |
| -------------------------------- | ------------------------------------------ |
| `loading`                        | `'Loading…'`                               |
| `empty`                          | `'No options'`                             |
| `selectAll`                      | `'Select all'`                             |
| `limit(max)`                     | `'Limit reached: up to max can be chosen'` |

## Theming

```scss
.sidebar {
    @include durusu.listbox-overrides((max-height: 12rem, border-radius: durusu.token(radius-md)));
    @include durusu.option-overrides((min-height: 32px, padding-block: 4px));
}
```

The mixin sets tokens for the listboxes inside the selector it is in. A name it does not know fails the build. Without Sass, set `--duc-listbox-<name>`. The rows are the option's tokens, and the select-all box the checkbox's.

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

Stable classes: `duc-listbox`, with `--focused`, `--disabled`, `--invalid`, `--multiple` and `--loading`; `__header`, `__select-all`, `__list`, `__list--empty` and `__status`.
