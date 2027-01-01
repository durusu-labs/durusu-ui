# Durusu UI — Autocomplete

An autocomplete is a text input that offers suggestions. **The value is whatever is typed**: a suggestion only fills it in. `[autocompleteTriggerFor]` on the input opens a `<durusu-autocomplete>` of `<durusu-option>`s, the same rows a select lists. **You filter them**: the panel shows the suggestions it is given. While the user types, the input's form holds the text; once they take a suggestion, its value. If only listed values are valid, use the combobox.

```html
<durusu-field>
  <label fieldLabel>Assignee</label>
  <input durusuInput [autocompleteTriggerFor]="people" [formControl]="assignee" />
</durusu-field>

<durusu-autocomplete #people [displayWith]="name">
  @for (person of matches(); track person.id) {
  <durusu-option [value]="person">
    <durusu-autocomplete-highlight [text]="person.name" />
  </durusu-option>
  }
</durusu-autocomplete>
```

```ts
readonly assignee = new FormControl<Person | string | null>(null);
private readonly typed = toSignal(this.assignee.valueChanges, { initialValue: null });
readonly matches = computed(() => {
  const value = this.typed();
  const text = typeof value === "string" ? value.toLowerCase() : "";
  return PEOPLE.filter((person) => person.name.toLowerCase().includes(text));
});
readonly name = (person: Person | null) => person?.name ?? "";
```

```ts
import { AutocompleteModule } from "@durusu/ui/autocomplete";
```

`AutocompleteModule` brings the autocomplete, its trigger, origin and highlight, and the option and option group. Each is standalone too: `Autocomplete`, `AutocompleteTrigger`, `AutocompleteOrigin`, `AutocompleteHighlight`, with `ListOption` and `OptionGroup` from `@durusu/ui/option`.

With `durusuInput`, the input draws its own box, or sits in an input group's: a plain one, with no chevron. In a `durusu-field`, the label is the input's `<label for>` and names the suggestions' listbox. The panel lines up with the box, at its width. Without a field, any `<input>` or `<textarea>` will do: give it an `aria-label`. In development, an input with no name logs a warning.

## Parts

| Part                            | What it is                                                                  |
| ------------------------------- | --------------------------------------------------------------------------- |
| `durusu-autocomplete`           | The suggestions, how a value reads, and the panel's settings.               |
| `[autocompleteTriggerFor]`      | On the input: opens the panel, the keyboard, the value. The value accessor. |
| `[autocompleteOrigin]`          | Another element for the panel to line up with.                              |
| `durusu-autocomplete-highlight` | A suggestion's label, with the typed part marked.                           |

### `durusu-autocomplete`

| Input                    | Type                 | Default              | Notes                                                                      |
| ------------------------ | -------------------- | -------------------- | -------------------------------------------------------------------------- |
| `displayWith`            | `(value) => string`  | the value as text    | A chosen value's text in the input.                                        |
| `compareWith`            | `(a, b) => boolean`  | `===`                | Which suggestion is the chosen value, for its check: by ID, for refetches. |
| `autoSelectActiveOption` | `boolean`            | config, then `false` | The arrows write the active suggestion's text into the input.              |
| `openOnClick`            | `boolean`            | config, then `false` | A click in the input opens the suggestions, as recent searches.            |
| `loading`                | `boolean`            | `false`              | Suggestions on their way: a spinner replaces the addons after it.          |
| `panelWidth`             | `number`             | the field's          | A width in pixels, for a narrow field. Never narrower than the field.      |
| `panelClass`             | `string \| string[]` | config, then none    | Classes on the overlay pane, for scoped theming.                           |
| `aria-label`             | `string`             | —                    | Names the listbox. Unset, the field's label does.                          |
| `aria-labelledby`        | `string`             | the field's label    | What names the listbox.                                                    |
| `id`                     | `string`             | generated            | The listbox's: the input's `aria-controls`.                                |

| Output                   | Payload                     | Notes                                                                                                                      |
| ------------------------ | --------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `optionSelected`         | `AutocompleteSelectedEvent` | `{ source, option, value }`: a click, or Enter or Tab on the suggestion arrowed to.                                        |
| `queryChange`            | `string`                    | What is typed, once typing rests (`searchDebounce`), for a server to search with.                                          |
| `autocompleteOpenChange` | `boolean`                   | On the input. Two-way, `[(autocompleteOpen)]`: whether the panel is open. Set to `true`, it waits for suggestions to show. |
| `opened`                 | `void`                      | Once the panel has entered.                                                                                                |
| `closed`                 | `AutocompleteCloseReason`   | Once it has left: `select`, `enter`, `escape`, `click`, `blur`, `tab`, `empty`, or `undefined` from `close()`.             |

`exportAs: 'durusuAutocomplete'`. `options` is a signal of its suggestions, in the order listed, and `query` one of what is typed in the input that has the panel.

### `[autocompleteTriggerFor]`

On an `<input>` or a `<textarea>`.

| Input                     | Type                 | Notes                                                                                                  |
| ------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------ |
| `autocompleteTriggerFor`  | `Autocomplete`       | Required: the suggestions it opens.                                                                    |
| `autocompleteConnectedTo` | `AutocompleteOrigin` | Line up with this, not the input's box.                                                                |
| `autocompleteDisabled`    | `boolean`            | A plain input: typing opens nothing, and it is no combobox. Turned on while open, it closes the panel. |

`open()`, `close()`, `panelOpen` (a signal). `exportAs: 'autocompleteTrigger'`.

### `durusu-autocomplete-highlight`

| Input    | Type                         | Default      | Notes                                          |
| -------- | ---------------------------- | ------------ | ---------------------------------------------- |
| `text`   | `string`                     | required     | The label.                                     |
| `filter` | `'contains' \| 'startsWith'` | `'contains'` | Where the typed text may match, as you filter. |

The typed part is marked in the design system's semibold, without case or accents, as the combobox marks its matches. Marking is all it does.

## The value

- **While the user types, the value is the text.** Filter on it: a string is what was typed, anything else was taken.
- **Taking a suggestion writes its value**, and the input shows `displayWith`'s text for it. A value written by the form shows the same way.
- `displayWith` is read as the value is shown, and again when it changes, or when a signal it reads does: IDs chosen before their names arrive show their names once they do. Never over text being typed.
- Free text is valid. Leaving, Escape, Tab and Enter all keep what is typed. A "pick from the list" rule is the combobox's.
- Text the input was written with stays until a form or a choice sets another.
- The chosen suggestion shows its check when the panel opens again, matched by `compareWith`.

## Keyboard

The ARIA editable combobox, with list autocomplete. Focus never leaves the input: the active suggestion is its `aria-activedescendant`, suggestions are never focused, and a press in the panel never blurs the input. **Nothing is active until the arrows move**: the pointer over a row does not make it Enter's.

| Key       | Closed                         | Open                                                             |
| --------- | ------------------------------ | ---------------------------------------------------------------- |
| Typing    | Open, if there are suggestions | Narrow; nothing active                                           |
| ↓, ↑      | Open on the first, or the last | Move, round from end to end; disabled suggestions passed over    |
| Alt+↓     | Open, nothing active           | —                                                                |
| Alt+↑     | —                              | Close                                                            |
| Enter     | The form's                     | Take the suggestion arrowed to; with none, close, and the form's |
| Tab       | —                              | Take the suggestion arrowed to, and leave; with none, close      |
| Escape    | Someone else's                 | Close and keep the text, and go no further: not a dialog's too   |
| Home, End | The text's                     | The text's                                                       |

## In the panel

The panel is the select's and the combobox's. It lines up with the field's box, or the origin given, or the input, at its width, below it, or above when there is no room, 4px from it. It shrinks to the room on that side and scrolls. It renders in a body-level overlay with no backdrop: a click outside closes it and lands, and a click in the field does not. One input has the panel at a time: another's typing takes it.

- **It opens while there are suggestions and closes when there are none.** There is no empty state. Asked for with none to show, it opens as soon as some arrive.
- **Loading**: a small circular progress stands in an input group in place of the addons after the input, the input is `aria-busy`, and the suggestions there are stay.
- **The count is announced** politely once typing rests, as "3 results", since focus is in the input.
- Show at most about eight suggestions; the panel scrolls beyond its `18rem`.
- Groups, icons, second lines and disabled rows: as in a select. See OPTION.md.

## Outside a field

```html
<div class="search" autocompleteOrigin #bar="autocompleteOrigin">
  <input
    aria-label="Search"
    [autocompleteTriggerFor]="pages"
    [autocompleteConnectedTo]="bar"
  />
</div>
<durusu-autocomplete #pages aria-label="Pages">…</durusu-autocomplete>
```

An input outside an input group has no room for the spinner, so loading shows only as `aria-busy`.

## With chips

On a chip grid's `chipInput`, a suggestion taken is added as a chip, with the chip input's `chipEnd`, and the input empties. Enter adds the suggestion arrowed to; with none, the chip input adds what is typed. See CHIPS.md.

```html
<durusu-chip-grid [formControl]="reviewers">
  @for (name of reviewers.value; track name) {
  <durusu-chip [value]="name" removable>{{ name }}</durusu-chip>
  }
  <input #typed chipInput [autocompleteTriggerFor]="people" (input)="query.set(typed.value)" />
</durusu-chip-grid>
```

## Forms

The trigger is the input's value accessor: `[formField]`, `formControlName`, `[formControl]` and `ngModel` all bind to it. `durusuInput` reads the form for the field: required, disabled and errors. A form disabling it closes the panel.

## Configuration

```ts
providers: [
  provideAutocompleteConfig({ openOnClick: true, searchDebounce: 400 }),
  provideAutocompleteLabels({
    loading: "Chargement…",
    results: (count) => `${count} résultat${count === 1 ? "" : "s"}`,
  }),
];
```

| Setting                  | Default | Notes                                           |
| ------------------------ | ------- | ----------------------------------------------- |
| `autoSelectActiveOption` | `false` | As the input.                                   |
| `openOnClick`            | `false` | As the input.                                   |
| `searchDebounce`         | `250`   | Milliseconds typing rests before `queryChange`. |
| `panelClass`             | none    | Classes on every pane.                          |

The words are their own provider, so a language's changes them alone: `loading`, the spinner's name, and `results(count)`, the count announced. Nested providers merge over the ones above them, and inputs win.

## Theming

The panel renders in a body-level overlay. `autocomplete-overrides()` writes onto the selector it is in: `:root`, or the pane's `panelClass`, reaches the panel; a scope round the field reaches the spinner. A name it does not know fails the build. The rows and group labels are the option's: `option-overrides()`.

```scss
@use "@durusu/ui" as durusu;

.brand-autocomplete {
  @include durusu.autocomplete-overrides(
    (
      panel-border-radius: durusu.token(radius-2xl),
      match-text-color: durusu.token(primary),
    )
  );
}
```

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

The panel names and values are the select's and the combobox's, so a theme reads the same in all three. It enters with a fade and a 4px rise from the field, and leaves with a fade; reduced motion keeps the fade. All styles sit in `@layer durusu.components`.
