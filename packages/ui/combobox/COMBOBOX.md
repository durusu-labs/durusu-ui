# Combobox

A select you can type in. Typing narrows a closed list of options, and the value is always one of them: one option, or several shown as chips. It draws its own box, a field round it gives it its label, hints and errors, and it works with any kind of form. In a `durusu-input-group` it gives up its box and sits in the group's.

```ts
import { ComboboxModule } from '@durusu/ui/combobox';
```

```html
<durusu-field>
    <label fieldLabel>Country</label>
    <durusu-combobox
        placeholder="Search countries"
        optionLabel="name"
        optionValue="code"
        [options]="countries"
        [(value)]="country"
    />
</durusu-field>
```

`ComboboxModule` brings `durusu-combobox` and its row template, `ng-template[comboboxOption]`. Both are standalone too. `exportAs: 'durusuCombobox'`.

## Select, combobox or autocomplete

|                       | Value                       | Typing                      |
| --------------------- | --------------------------- | --------------------------- |
| `durusu-select`       | an option's                 | jumps to an option by name  |
| `durusu-combobox`     | an option's, one or several | narrows the list            |
| `durusu-autocomplete` | the text, or a suggestion's | free text, with suggestions |

Use a combobox above about fifteen options; below that, a select is quicker. When free text is a valid value, use an autocomplete.

The combobox is built from the same parts as the select: its rows are `durusu-option`s and `durusu-optgroup`s, its panel is the select's panel, with the same tokens, and its forms are `FormBinding`.

## Anatomy

- **input**: editable; shows the chosen option's label.
- **chips**: with `multiple`, one per chosen option, before the input.
- **clear**: an optional button at the end, while something is chosen or typed.
- **chevron**: a button at the end that opens the full list. A spinner replaces it while `loading`.
- **panel**: the select's panel, of `durusu-option` rows.

## Options

`options` is an array of anything. Accessors read each item; each takes a key, such as `'name'`, or a function, such as `(country) => country.name`:

| Accessor            | What it reads                        | Unset            |
| ------------------- | ------------------------------------ | ---------------- |
| `optionLabel`       | what the row and the input show      | the item as text |
| `optionValue`       | what choosing the item chooses       | the item itself  |
| `optionDisabled`    | whether the item can't be chosen     | none disabled    |
| `optionDescription` | a second line under the label        | none             |
| `groupBy`           | the heading the item is listed under | no headings      |

**Objects as values.** An object fetched again from a server is a new object, so give `compareWith` to match values by ID.

**Disabled options** are listed and faded. The arrows pass over them, and they can't be chosen.

## Filtering

`filter` decides which options show for what is typed. It takes the `OptionFilter` type from `@durusu/ui/option`, so a filter finds the same rows in every list built on the option:

| `filter`                          | Matches                                                     |
| --------------------------------- | ----------------------------------------------------------- |
| `'contains'` (default)            | the label anywhere                                          |
| `'startsWith'`                    | the start of any word of the label: "york" finds "New York" |
| `'none'`                          | every option, because a server filtered them                |
| `(item, query, label) => boolean` | your own, such as a dialling code by its digits             |

`contains` and `startsWith` ignore case and accents: "sao" finds "São Paulo" and "cote" finds "Côte d'Ivoire".

The first match is active as you type, so Enter takes it. The typed part of each label is set in a `<mark>`, semibold. A row template gets the `query` to mark it itself.

When nothing matches, the panel shows one muted line, "No results for “…”". Once typing rests, the count of matches is announced, because focus stays in the input and the list's change is heard rather than seen.

## From a server

```html
<durusu-combobox
    filter="none"
    optionLabel="name"
    [options]="results()"
    [loading]="searching()"
    [(value)]="repository"
    (queryChange)="search($event)"
/>
```

`queryChange` emits what is typed once typing rests: after `searchDebounce`, 250ms by default. It emits `''` once the typed text is gone, chosen or left, so a server lists everything again. While `loading`, a spinner replaces the chevron, and the panel says "Loading…".

The combobox keeps the label of each option chosen, so a value whose item has gone from `options`, as when the results move on, still shows its label.

## Several values

With `multiple`:

- the value is an array, in the order the options were chosen;
- each choice is a chip before the input, and the field grows as the chips wrap;
- every row shows a box, and the panel stays open as the user chooses;
- choosing a chosen row removes it;
- each choice is a `<durusu-chip>` from `@durusu/ui/chips`, an in-field chip with a remove button named "Remove …", which says the chip is gone as it goes. `provideChipsLabels()` words them.

The chips are a grid. Backspace, or the arrow back, at the start of the input moves to the last chip. On a chip, the arrows move between chips and on to the input, Home goes to the first chip, End and Escape go back to the input, and Backspace or Delete removes the chip. The field keeps its focused edge while focus is on a chip.

A disabled combobox shows its chips without remove buttons.

## Making new options

`createWith: (text) => item` offers text that matches no label, without case or accents, as a last row, "Add “…”". Choosing it makes the item, chooses it, and emits `created` with the text and the item. Add the item to `options` to list it from then on.

```html
<durusu-combobox
    multiple
    [options]="tags()"
    [createWith]="makeTag"
    [(value)]="labels"
    (created)="tags.update((tags) => [...tags, $event.item])"
/>
```

## Rows of your own

```html
<durusu-combobox optionLabel="name" optionDescription="email" [options]="people" [(value)]="assignee">
    <ng-template comboboxOption [comboboxOptionOf]="people" let-person let-query="query">
        <app-initials [name]="person.name" /> {{ person.name }}
    </ng-template>
</durusu-combobox>
```

The template draws the row's label. The row stays a `durusu-option`, with its role, its check, its box, its active state and its keys. Its context:

| Name        | Value                      |
| ----------- | -------------------------- |
| `$implicit` | the item                   |
| `label`     | the item's label           |
| `query`     | what is typed              |
| `selected`  | whether the item is chosen |

Give the items to `[comboboxOptionOf]` under `strictTemplates`, and `let-person` is typed as one of them. It changes nothing at run time. Use `optionDescription` for a second line: the option sets it under the label.

The panel renders in the overlay, outside your page. A row template's content takes the styles of the component that declares it; anything else in the panel is styled through a `panelClass`.

## Keyboard

The keys are the ARIA editable combobox's, with list autocomplete. Focus stays in the input: the active row is its `aria-activedescendant`.

| Key                   | Closed                                       | Open                                    |
| --------------------- | -------------------------------------------- | --------------------------------------- |
| Typing                | opens, narrowed, the first match active      | narrows, the first match active         |
| Arrow Down, Arrow Up  | opens the full list on the first or last row | moves, wrapping, past disabled rows     |
| Alt+Arrow Down / Up   | opens with no row active                     | closes                                  |
| Enter                 | left to the form                             | chooses the active row; submits no form |
| Escape                | left to the page                             | clears the typed text, then closes      |
| Tab                   | moves on                                     | closes and moves on, choosing nothing   |
| Backspace, arrow back | at the input's start, moves to the last chip | the same                                |

Enter held down chooses once, and Backspace held to delete the text stops at its start.

A single combobox closes as it chooses. Escape stops at the combobox, so a dialog around it stays open.

**Focus.** Taking focus selects the chosen label, so that typing replaces it.

**Leaving with text typed.** Focus leaving, a click outside or Escape settles text that no option was chosen for. Text that is exactly one option's label, without case or accents, chooses it. An emptied input clears a single choice. Any other text goes, and the input shows the choice again.

## Inputs

| Input                                               | Description                                                             |
| --------------------------------------------------- | ----------------------------------------------------------------------- |
| `options`                                           | The items to choose from.                                               |
| `optionLabel`, `optionValue`, `optionDisabled`      | A key or a function.                                                    |
| `optionDescription`, `groupBy`                      | A key or a function.                                                    |
| `value`                                             | The choice; an array with `multiple`. Two-way.                          |
| `multiple`                                          | Several choices, as chips. Set it once.                                 |
| `placeholder`                                       | Shown in the empty input.                                               |
| `filter`                                            | `'contains'`, `'startsWith'`, `'none'` or a function. Config.           |
| `loading`                                           | A spinner for the chevron, and "Loading…" in the panel.                 |
| `createWith`                                        | Makes an item from text that matches no label.                          |
| `compareWith`                                       | Whether two values are the same choice. Defaults to `===`.              |
| `showClear`                                         | A clear button while something is chosen or typed. Config, `false`.     |
| `openOnClick`                                       | Whether a click in the input opens the panel. Config, `true`.           |
| `panelWidth`                                        | The panel's width in pixels; never narrower than the field.             |
| `panelClass`                                        | Classes on the overlay pane. Config.                                    |
| `disabled`, `required`                              | When no form says.                                                      |
| `showErrors`                                        | When errors show. Config, `'touched'`.                                  |
| `aria-label`, `aria-labelledby`, `aria-describedby` | A name outside a field, or labels and descriptions besides the field's. |
| `id`                                                | The input's ID, which the field's label is `for`. Generated.            |

## Outputs

| Output            | Emits                                                                                                                                                                            |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `selectionChange` | `ComboboxChange`, `{ source, value }`, when the user chooses, removes, creates or clears. A value written by a form or by `[value]` does not emit.                               |
| `queryChange`     | What is typed, once typing rests.                                                                                                                                                |
| `created`         | `ComboboxCreated`, `{ text, item }`, once a made item is chosen.                                                                                                                 |
| `openChange`      | Two-way, `[(open)]`: whether the panel is open. An open it refuses, as while disabled, sets it back to `false`.                                                                  |
| `opened`          | Once the panel has finished entering.                                                                                                                                            |
| `closed`          | `ComboboxCloseReason` once the panel has finished leaving: `'select'`, `'escape'`, `'click'`, `'blur'`, `'tab'`, `'empty'` (nothing left to show), or `undefined` for `close()`. |

## Members

| Member                                                              | Description                     |
| ------------------------------------------------------------------- | ------------------------------- |
| `open()`, `close()`, `toggle()`                                     | The panel.                      |
| `clear()`                                                           | Clears the choice and the text. |
| `focus(options?)`                                                   | Focuses the input.              |
| `query()`                                                           | What is typed.                  |
| `filtered()`                                                        | The matching items, as listed.  |
| `panelOpen()`, `focused()`, `empty()`, `disabled()`, `errorState()` | Its state.                      |

## Forms

The combobox is a value accessor and a field control, so it binds to a signal form's `[formField]`, to `formControlName` or `[formControl]`, to `ngModel`, or to `[(value)]` alone.

It is touched once focus leaves it. In a field, the field's label is a `<label for>` of the input, and the field's hints, or its errors once they show, describe it. Outside a field, give it an `aria-label`; a combobox with no name warns in development.

## Accessibility

- **Roles.** The input is `role="combobox"` with `aria-autocomplete="list"`, `aria-expanded`, `aria-controls`, `aria-activedescendant` and, while `loading`, `aria-busy`. The list is a `listbox`, named by the field's label, and `aria-multiselectable` with `multiple`. The chips are a `grid` named "Chosen", one row per chip.
- **What changes is said.** The count of matches, once typing rests, and each chip removed, are announced through the live announcer: the count by the combobox, the removal by the chip.
- **Buttons.** The clear and chevron buttons are named and out of the tab order, and pressing them keeps focus in the input. A chip's remove button is the chips package's, named "Remove …".
- **Forced colours.** The match is underlined, and the buttons take the system colours, as the chips do.

## Configuration

```ts
providers: [
    provideComboboxConfig({ filter: 'startsWith', showClear: true }),
    provideComboboxLabels({
        empty: (query) => `Aucun résultat pour « ${query} »`,
        results: (count) => `${count} résultats`
    })
];
```

Nested providers merge over the ones above them, and a combobox's own inputs win over both.

| `provideComboboxConfig()` | Default      |
| ------------------------- | ------------ |
| `filter`                  | `'contains'` |
| `openOnClick`             | `true`       |
| `showClear`               | `false`      |
| `searchDebounce`          | `250`        |
| `showErrors`              | `'touched'`  |
| `panelClass`              | `[]`         |

| `provideComboboxLabels()` | Default                                     |
| ------------------------- | ------------------------------------------- |
| `toggle`                  | `'Show options'`                            |
| `clear`                   | `'Clear'`                                   |
| `loading`                 | `'Loading…'`                                |
| `empty(query)`            | `No results for “query”`                    |
| `create(text)`            | `Add “text”`                                |
| `results(count)`          | `'No results'`, `'1 result'`, `'n results'` |
| `chips`                   | `'Chosen'`                                  |

The chips' own words, "Remove …" and "… removed", are `provideChipsLabels()`'s.

## Theming

```scss
@use '@durusu/ui' as durusu;

.tonal-tags {
    @include durusu.combobox-overrides((chevron-color: durusu.token(primary)));
    @include durusu.chip-overrides(
        (
            outlined-background-color: durusu.token(primary-container),
            outlined-text-color: durusu.token(on-primary-container),
            outlined-border-color: transparent
        )
    );
}
```

The mixin writes the tokens onto the selector it is in, and a name it does not know fails the build. The panel renders in the overlay, so a class around the field reaches the input, and `:root` or a `panelClass` reaches the panel. Without Sass, set `--duc-combobox-<name>`.

The field's tokens draw the box and its states, and the input's tokens (`--duc-input-*`) its text, placeholder, caret and selection, as for a text input. The rows are the option's tokens. The panel's names and values are the select's. The chips are the chips package's: theme them with `chip-overrides()`.

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

The panel enters with a fade and a rise of `enter-distance` from the field, and leaves with a fade. Reduced motion keeps the fade and drops the rise. The height of its box is the field's `size`, or else `provideComboboxConfig({ size })`.

### Stable classes

- `duc-combobox`, with `--focused`, `--disabled`, `--invalid`, `--empty`, `--multiple`, `--loading` and `--open`;
- `__trigger`, `__chips`, `__input`, `__clear`, `__toggle`, `__chevron`, `__spinner`;
- in the panel: `__panel` (`--open`, `--leaving`, `--above`), `__surface`, `__list` (`--empty`), `__match`, `__create`, `__create-icon`, `__status`.
