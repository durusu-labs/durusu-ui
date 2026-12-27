# Durusu UI — Option

`<durusu-option>` is one choice in a list, and `<durusu-optgroup>` is a heading over some of them. They belong to no component: a select, a combobox, an autocomplete, a listbox, a timepicker, a picklist, or any list of your own that provides `DURUSU_OPTION_PARENT`, draws them alike.

```html
<durusu-select [(value)]="fruit">
    <durusu-option value="apple">Apple</durusu-option>
    <durusu-optgroup label="Citrus">
        <durusu-option value="lemon">Lemon</durusu-option>
        <durusu-option value="lime" disabled>Lime</durusu-option>
    </durusu-optgroup>
    <durusu-option>None</durusu-option>
</durusu-select>
```

```ts
import { ListOption, OptionGroup } from '@durusu/ui/option';
```

For an NgModule, import `OptionModule`. `SelectModule` brings both with the select.

The option's class is `ListOption`, not `Option`, because `Option` is a browser global (`new Option()`), which the naming lint forbids shadowing. Its selector and `exportAs` keep the name consumers write, `durusu-option` and `durusuOption`, so templates do not change. See [Names](#names).

## The option

| Input      | Type      | Notes                                                                                  |
| ---------- | --------- | -------------------------------------------------------------------------------------- |
| `value`    | `T`       | What choosing it chooses. With no value, or `null` or `undefined`, the option clears.  |
| `disabled` | `boolean` | The option's own. A disabled group or the parent can disable it too; see `disabled()`. |
| `id`       | `string`  | Generated unless given. The parent's `aria-activedescendant` names it.                 |

| Output   | Payload         | Notes                                                                                                                                          |
| -------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `picked` | `ListOption<T>` | Emits when the user picks it, by a click or by the parent's Enter or Space. It emits after the parent acted, so `selected()` is the new state. |

| Read        | Notes                                                                                                  |
| ----------- | ------------------------------------------------------------------------------------------------------ |
| `selected`  | Signal: whether the parent has it chosen.                                                              |
| `active`    | Signal: whether it is the row the keyboard is on.                                                      |
| `disabled`  | Signal: its own `disabled`, its group's, or its parent's `_isOptionDisabled`, such as a reached limit. |
| `viewValue` | Its label's text, without an icon's or a description's: what the trigger shows and typeahead matches.  |

`exportAs: 'durusuOption'`.

A disabled option is never chosen, and is drawn without colour: no state layer, no tint, and its text, icon, description and check in `disabled-text-color`; its box takes the checkbox's disabled look. An `OptionCursor` passes over it unless the parent gives a `skip` of its own. A row the parent hides, as a filter does, is not drawn and is never reached.

### Icon and description

An icon or an avatar goes at the start with `optionIcon`. A second line goes under the label with `optionDescription`. The rest of the content is the label:

```html
<durusu-option value="pdf">
    <svg optionIcon>…</svg>
    Report.pdf
    <span optionDescription>2.4 MB, edited today</span>
</durusu-option>
```

The label and the description each stay on one line, and a long one ends in an ellipsis. When the pointer comes onto a row whose label is cut off, the row takes the whole label as its `title`, unless you gave it a `title` of your own.

### How a chosen row looks

A single parent marks the chosen row with a check at its end. A multiple parent shows a box at every row's start, checked once the row is chosen. The box is the checkbox's own look, `durusu-pseudo-checkbox` from `@durusu/ui/checkbox`, drawn by the checkbox's stylesheet and themed by `checkbox-overrides()`. It is not a `durusu-checkbox`: the row is the control, and its role and state are the listbox's. A checkbox inside it would be a second control, another stop for focus and another thing announced.

Every chosen row takes the accent colour on its label. A row with a check, as in a single list, also takes a primary tint under it, `selected-background-color`, and shows the check at its end. A row with a box, as in a multiple list, shows its choice by the checked box and the colour alone, with no tint. The label keeps its weight, because a weight change shifts its width. Over the background is the state layer, as a button's or a menu item's: the pointer over the row, the keyboard on it and a press are each a stronger wash of the row's own colour, stacked on the tint where there is one.

## The group

| Input      | Type      | Notes                                        |
| ---------- | --------- | -------------------------------------------- |
| `label`    | `string`  | Required. The heading, and the group's name. |
| `disabled` | `boolean` | Disables every option in it.                 |

`role="group"`, named by its label through `aria-labelledby`. The label is not an option, so the keys pass over it. The group projects everything in it, so options a wrapper component renders are kept. A group whose every option the parent hides is hidden too.

## The parent

The option keeps no state except whether it is active. Its parent, provided as `DURUSU_OPTION_PARENT`, owns the rest:

```ts
export interface OptionParent {
    readonly multiple: Signal<boolean>;
    readonly checkbox?: Signal<boolean>;
    readonly useActiveDescendant: boolean;
    readonly activeOption?: Signal<AnyOption | null>;
    _isSelected(option: AnyOption): boolean;
    _isOptionDisabled?(option: AnyOption): boolean;
    _isOptionHidden?(option: AnyOption): boolean;
    _optionPicked(option: AnyOption): void;
    _optionHovered?(option: AnyOption): void;
}
```

- **`checkbox`**, optional, says whether rows show the box. When it is left out, they do when the parent is `multiple`. A picklist's rows are always several, and its `checkbox` input decides: when it is off, a chosen row takes the check at its end.
- **Chosen** is asked, not told. Each option's `selected` is a `computed` over `_isSelected`, so it follows the parent's value with no copy to keep in step. A value written before its options exist shows once they come.
- **Disabled** and **hidden** are asked the same way, through the optional `_isOptionDisabled` and `_isOptionHidden`. Use the first for a disabled list, or for the rows that cannot be chosen once a limit is reached. Use the second for a filter. A hidden row has the `hidden` attribute, takes no click, and is passed over by an `OptionCursor`.
- **A click** is told. The option calls `_optionPicked`, then emits `picked`. The keyboard is the parent's alone: the option handles no keys, so Enter is never handled twice.
- **The pointer** is told through the optional `_optionHovered`, when it first moves on a row and not when the row comes under it. A list that the arrow keys or the wheel scroll under a resting pointer tells nothing, so the pointer never takes the active row from the keys.
- **Active** is read, as chosen is. Each option's `active` is a `computed` over the parent's `activeOption`, so exactly one row paints as active with nothing to mark or unmark. A parent without `activeOption` can mark rows itself with `_setActive()`.
- **`useActiveDescendant`** is read once. When it is `false`, as in a select, rows take focus, the active one is the list's single tab stop, and `aria-selected` says what is chosen. When it is `true`, as in a combobox, focus stays in the input, rows take no tab stop, and `aria-selected` marks the active row, unless the parent is `multiple`: in a multiselectable listbox `aria-selected` is a row's chosen state, wherever the keyboard is.

Every hook is read inside a `computed`, so it must read signals only.

## Building a parent

Every list of options in the library is built from the same three parts, and yours can be too: select, combobox, autocomplete, listbox, timepicker and picklist all use them.

```ts
import {
    DURUSU_OPTION_PARENT,
    ListOption,
    OptionCursor,
    type AnyOption,
    type OptionParent
} from '@durusu/ui/option';
import { sameValue, ValueSelection } from '@durusu/base/collections';

@Component({
    selector: 'my-list',
    providers: [{ provide: DURUSU_OPTION_PARENT, useExisting: forwardRef(() => MyList) }],
    host: { role: 'listbox', '(keydown)': '_onKeydown($event)' }
})
export class MyList implements OptionParent {
    readonly value = model<unknown>(null);
    readonly multiple = input(false);
    readonly compareWith = input(sameValue);
    readonly useActiveDescendant = false;
    private readonly _options = contentChildren(ListOption, { descendants: true });

    private readonly _selection = new ValueSelection({
        value: this.value,
        multiple: this.multiple,
        compareWith: this.compareWith,
        commit: (value) => this.value.set(value)
    });

    private readonly _cursor = new OptionCursor({
        options: this._options,
        focus: 'rows',
        wrap: true,
        homeAndEnd: true
    });

    readonly activeOption = this._cursor.rowActive;

    _isSelected(option: AnyOption): boolean {
        return this._selection.has(option.value());
    }

    _optionPicked(option: AnyOption): void {
        this._selection.pick(option.value());
    }

    protected _onKeydown(event: KeyboardEvent): void {
        const active = this._cursor.active();
        if (active && (event.key === 'Enter' || (event.key === ' ' && !this._cursor.isTyping()))) {
            event.preventDefault();
            active._pick();
            return;
        }
        this._cursor.onKeydown(event);
    }
}
```

The usage examples have two complete parents: a listbox with focus in its rows, and a combobox with focus in its input.

### The selection

The value is a `ValueSelection` from `@durusu/base/collections`, the one selection every list of options shares. It holds no copy of the value. It reads yours, so a value a form writes is the selection at once, and it writes changes back through `commit`. See `COLLECTIONS.md` for its options and methods.

A row is chosen when `has(option.value())` is true. Pass `listed` as the rows' values to keep a multiple value in the rows' order. Pass `sameValue` as `compareWith` when identity is what you mean, and the selection looks values up in a set.

### OptionCursor

`OptionCursor` is the row the keys are on. Its keys are a `KeyManager`'s: arrows, Home and End, and typeahead by the rows' labels unless `typeahead: false`.

- `focus: 'rows'` focuses the active row, one tab stop for the list. `focus: 'input'` keeps focus where it is and gives `activeId()` for the input's `aria-activedescendant`.
- `shown`: while it is false, as in a closed panel, no row is active or revealed, but the keys still move, as a closed select's arrows change its value.
- `moveTo(row)` moves to and reveals a row; `moveToFirst()` and `moveToLast()` move to the ends. `mark(row)` makes a row active without revealing it, as for the pointer's row or a filter's first match.
- `active()` is the active row, current as soon as a move returns. `rowActive()` is the same row in a signal of its own, and is the one to give the options as `activeOption`: rows that read `active()` are all checked again whenever a row comes or goes.
- Revealing a row scrolls it into view. A group's first row brings the group's heading with it, since the keys never land on a heading.
- `skip` says which rows the keys pass over. It defaults to the disabled ones. Rows the parent hides are always passed over.
- `reveal` is your own way to bring a row into view, such as a scroll area's.
- `destroy()` ends the typeahead timer; call it from your parent's `DestroyRef`.

### Rows from data, and filtering

`toOptionRows(items, label, value, disabled)` and `groupOptionRows(rows, groupBy)` turn `[options]` data into rows and headings, as the combobox and the listbox do. Each accessor is a key, such as `'name'`, or a function.

`matches(filter, item, query, label)` says whether a row shows for what is typed, and `segments(label, query, filter)` cuts its label into runs with the match marked, for a row to draw. They find the same match, and drawing each run as an element, as below, keeps template white space out of the label. `'contains'` matches anywhere; `'startsWith'` matches at the start of any word, and a query may span words, as "york c" for "New York City". Both ignore case and accents, through `fold()`: "sao" finds "São Paulo", however the accent is encoded and whatever the browser's language. `'none'` shows every row, as when a server filtered them, and a function of your own decides for itself.

```html
@for (row of shown(); track row.key) {
<durusu-option [value]="row.value" [disabled]="row.disabled">
    @for (run of segments(row.label, query(), 'contains'); track $index) {
        @if (run.match) {
        <mark>{{ run.text }}</mark>
        } @else {
        <span>{{ run.text }}</span>
        }
    }
</durusu-option>
}
```

## Ripple

While the app's ripples are on, a pressed option ripples across its row, in every parent. They are off by default; see [RIPPLE.md](../ripple/RIPPLE.md). A disabled option does not ripple. While they are on, the ripple is the press: the part keeps its hover tint rather than darkening as a whole.

## Theming

Options render in a body-level overlay, so theme them at `:root`, or on the pane through the parent's `panelClass`. `option-overrides()` writes onto the selector it is in, not into `.duc-option`, and fails the build on a name that is not one of the option's tokens:

```scss
@use '@durusu/ui' as durusu;

.brand-pane {
    @include durusu.option-overrides(
        (
            selected-text-color: durusu.token(tertiary),
            checkmark-color: durusu.token(tertiary)
        )
    );
    // The multiple box is the checkbox's: theme it as one.
    @include durusu.checkbox-overrides(
        (
            checked-background-color: durusu.token(tertiary)
        )
    );
}
```

- Row: `min-height`, `two-line-min-height`, `padding-inline`, `padding-block`, `gap`, `border-radius` (concentric with the panel's), `icon-size`
- Colours: `text-color`, `icon-color`, `selected-text-color`, `selected-background-color` (the tint of a chosen row with no box), `checkmark-color`, `disabled-text-color`
- State layer: `overlay-color` (the row's own text colour, so a chosen row's layer takes its accent), at the system's `opacity-hover` (also the keyboard position) and `opacity-press`
- Description: `description-text-color`, `description-font`
- Group label: `optgroup-label-padding-block`, `optgroup-label-text-color`, `optgroup-label-font`
- Type: `font` (body medium). A chosen row keeps its weight.
- Motion: `transition-duration`, `transition-easing`

The state layer is the panel rows' shared one, `row-tint()` in `common/styles/_overlay-panel`, so an option tints exactly as a menu item does. It is one background colour: `color-mix()` of the overlay colour, at the state's opacity, into the row's own background. Hover, the keyboard position and a press each write theirs; on a chosen row with no box they mix into `selected-background-color`, so the layer stacks on the tint and both transition together. Mixing an opaque colour this way is the same as painting it over the base, so no second layer or pseudo-element is needed.

A row is 2.25rem tall, the height of a medium control, and 4rem with a description. Padding is 8px across and 6px above and below, and the corners are concentric with the panel's: `radius-xl` less its 4px padding, `radius-lg`.

In forced colours the keyboard position is outlined, the check drawn in `Highlight`, and a disabled row in `GrayText`.

### Token names

Tokens are named after the CSS properties they set, without the component's name again: `min-height`, not `option-min-height`. Backgrounds are `-background-color`, text is `-text-color`, and `-color` alone is a mark's: the check, the icon. A chosen row's label and its check are two tokens, `selected-text-color` and `checkmark-color`. A disabled row loses its colour through `disabled-text-color`, as every disabled control does.

## Names

| Class         | Selector          | `exportAs`       |
| ------------- | ----------------- | ---------------- |
| `ListOption`  | `durusu-option`   | `durusuOption`   |
| `OptionGroup` | `durusu-optgroup` | `durusuOptgroup` |

Neither class name spells its selector, so the UI library's lint config maps them, as it maps `Modal` to `dialog`:

```js
...durusuNaming({ layer: 'ui', aliases: { ListOption: 'option', OptionGroup: 'optgroup' } })
```
