# Durusu UI — Select

`<durusu-select>` picks one value, or several, from a closed list of `<durusu-option>`s. It draws its own box, with its hover, focus, invalid and disabled states. A `durusu-field` round it gives it its label, its hints and its errors, and outside a field it needs an `aria-label`. The height of its box is the field's `size`, or else `provideSelectConfig({ size })`. In a `durusu-input-group` it gives up its box and sits in the group's.

```html
<durusu-field>
    <label fieldLabel>Role</label>
    <durusu-select [(value)]="role" placeholder="Choose a role">
        <durusu-option value="admin">Administrator</durusu-option>
        <durusu-option value="editor">Editor</durusu-option>
        <durusu-option value="viewer" disabled>Viewer</durusu-option>
    </durusu-select>
    <durusu-hint>What they can change.</durusu-hint>
</durusu-field>
```

```ts
import { Select } from '@durusu/ui/select';
import { ListOption } from '@durusu/ui/option';
```

Import the standalone `Select` and `ListOption`, or `SelectModule`, which brings the select, its parts, the option and the option group.

Use a select for five or more options, or where space is tight; fewer read better as a radio group. A select has no search box: for a long list the user types into, use the combobox. The placeholder ("Choose a role") is never an option.

## `<durusu-select>`

| Input              | Type                 | Default            | Notes                                                                     |
| ------------------ | -------------------- | ------------------ | ------------------------------------------------------------------------- |
| `value`            | `unknown`, two-way   | `null`             | `[(value)]`; an array when `multiple`.                                    |
| `multiple`         | `boolean`            | `false`            | A box on every row; the panel stays open as the user chooses. Set once.   |
| `placeholder`      | `string`             | `''`               | Shown while nothing is chosen.                                            |
| `showSelectAll`    | `boolean`            | `false`            | With `multiple`, a Select all box at the top of the panel.                |
| `showClear`        | `boolean`            | config → `false`   | A button in the field that clears the choice, once there is one.          |
| `loading`          | `boolean`            | `false`            | A spinner replaces the chevron, and the panel says "Loading…".            |
| `compareWith`      | `(a, b) => boolean`  | `===`              | For objects fetched again from a server: match them by ID.                |
| `disabled`         | `boolean`            | `false`            | Also set by a disabled form control.                                      |
| `required`         | `boolean`            | `false`            | Besides any validator of its form.                                        |
| `showErrors`       | `ShowErrors`         | config → `touched` | When an invalid select shows its errors: `touched`, `dirty`, `submitted`. |
| `panelClass`       | `string \| string[]` | config → none      | Classes on the overlay pane, for scoped theming.                          |
| `id`               | `string`             | generated          |                                                                           |
| `aria-label`       | `string`             | —                  | The name of a select outside a field.                                     |
| `aria-labelledby`  | `string`             | —                  | Read before the field's label.                                            |
| `aria-describedby` | `string`             | —                  | Read before the field's hints or errors.                                  |

| Output            | Payload             | Notes                                                                                                           |
| ----------------- | ------------------- | --------------------------------------------------------------------------------------------------------------- |
| `valueChange`     | `unknown`           | From the two-way `value`, for any change, a form's included.                                                    |
| `selectionChange` | `SelectChange`      | `{ source, value }`: the user chose or cleared. A form or `[value]` does not emit.                              |
| `openChange`      | `boolean`           | Two-way, `[(open)]`: whether the panel is open. An open it refuses, as while disabled, sets it back to `false`. |
| `opened`          | `void`              | Once the panel has entered.                                                                                     |
| `closed`          | `SelectCloseReason` | Once the panel has left: `'click'`, `'escape'`, `'tab'`, `'select'`, or `undefined` from `close()`.             |

| Member                          | Notes                                            |
| ------------------------------- | ------------------------------------------------ |
| `open()`, `close()`, `toggle()` |                                                  |
| `focus(options?)`               |                                                  |
| `panelOpen`                     | Signal.                                          |
| `selected`                      | Signal: the chosen options, in the order listed. |
| `empty`                         | Signal: nothing shows as chosen.                 |

`exportAs: 'durusuSelect'`.

### Parts

| Part            | Selector                     | What it does                                                               |
| --------------- | ---------------------------- | -------------------------------------------------------------------------- |
| `SelectTrigger` | `ng-template[selectTrigger]` | Replaces the chosen names in the field. See [In the field](#in-the-field). |
| `SelectHeader`  | `[selectHeader]`             | Pinned above the list, out of its scroll.                                  |
| `SelectFooter`  | `[selectFooter]`             | Pinned below the list, out of its scroll.                                  |

### Anatomy

- **Trigger**: the field's control. It shows the value, or the placeholder, and a chevron.
- **Panel**: the listbox's surface, in a body-level overlay, as wide as the select's box.
- **Option**: a row. See OPTION.md.

### States

- The trigger takes the field's hover, focus, invalid and disabled states.
- **Open**: the field keeps its focused 2px `primary` edge, wherever focus is, and the chevron turns over in 150ms.
- **Loading**: a small spinner in the chevron's place, `aria-busy` on the select, and one muted "Loading…" line in the panel.
- **Empty**: with no options the select does not open, unless it is loading. Options removed while it is open leave one muted "No options" line.

## The value

The value is the select's, and the options ask it whether they are chosen. So:

- A value written before its options exist, as options fetched later, is kept, and shows once they come.
- With `multiple`, a chosen value with no option, filtered out of your list or still loading, is kept when another is toggled. Values come in the order the options are listed, any without an option after.
- An option with no value, `null` or `undefined`, clears: `<durusu-option>None</durusu-option>`.
- `compareWith` decides what is the same choice: `(a, b) => a?.id === b?.id`.

## Forms

Signal, reactive or template-driven, as the input: `[formField]`, `formControlName` or `[formControl]`, `[(ngModel)]`. The select is its own value accessor, and reads its form's disabled and required states and when to show errors through `FormBinding`, as `durusuInput` does. Closing the panel counts as a visit: the form is touched, even if focus went elsewhere.

```html
<durusu-select [formField]="order.plan">…</durusu-select>
```

## Keyboard

| Key              | Closed                               | Open                                 |
| ---------------- | ------------------------------------ | ------------------------------------ |
| Enter, Space     | Open                                 | Choose and close; `multiple` toggles |
| ↓ ↑, Alt+↓       | Open, on the chosen row or the first | Move; Alt+↑ or Alt+↓ closes          |
| Home, End        | Open on the first or last row        | Move to the first or last row        |
| A letter         | Choose by name, without opening      | Move by name                         |
| Shift+↓, Shift+↑ | —                                    | `multiple`: move and toggle          |
| Ctrl+A           | —                                    | `multiple`: all, or none             |
| Escape           | —                                    | Close without a change               |
| Delete           | Clear, while the clear button shows  | —                                    |
| Tab              | —                                    | Choose the active row and leave      |

Enter and Space held down act once. Enter chooses even while a name is being typed; Space is then part of the name. Tab and Shift+Tab go on from the select, wherever its panel is on the page.

When the options change while the panel is open, focus stays in the list: on the chosen row, else the first, and on the select when there is none. The row under the pointer is the active one, and the list does not scroll to it.

The panel scrolls the chosen row into view as it opens. A choice made by typing with the panel closed is announced, since nothing moves on screen. Closed, typing passes over disabled options; open, the arrows reach them, as a listbox's do, but never choose them.

## In the field

A single select shows the chosen option's name. A multiple one names its choices, comma-joined
in the order the options are listed ("Editor, Viewer"). When they do not fit, it shows the names
that fit and then the rest as a muted count, "Editor, Viewer +3 more", with every name in its
tooltip. Chips, the combobox and the treeselect count theirs the same way.

- The count is the choice's, not the list's: a chosen value whose option is filtered out or still loading is counted too.
- At least the first name shows; if even it does not fit, it ends in an ellipsis.
- The words are a label, so a language changes them: ``provideSelectLabels({ more: (n) => `+${n} autres` })``.

Anything else, such as chips, an icon beside the name or a count alone, is a `selectTrigger` template. It gets the value as `let-value`, the chosen options as `let-options="options"`, and whether nothing is chosen as `let-empty="empty"`:

```html
<durusu-select multiple [(value)]="labels">
    <ng-template selectTrigger let-options="options">
        {{ options[0]?.viewValue }} @if (options.length > 1) { and {{ options.length - 1 }} more }
    </ng-template>
    …
</durusu-select>
```

## In the panel

The panel lines up with the select's box, or its input group's, at the box's width, 2px below it, or above when there is no room. It is at most `18rem` tall, and shrinks to the room on its side. It renders in a body-level overlay with no backdrop, so a click outside closes it and lands, and it follows the field as the page scrolls.

Rows take focus, the active one the list's single tab stop, so a screen reader reads each as it is reached.

`selectHeader` and `selectFooter` pin your content above and below the list, out of its scroll, each parted from it by a hairline. With either, or with the Select all box, Tab moves within the panel, and past its ends it closes the panel and goes on from the select. From the header, the arrows, Enter and Escape still reach the list; other keys are the content's, as is Enter on a button or a link.

```html
<durusu-select multiple [(value)]="reviewers">
    <span selectHeader class="hint">Up to three reviewers</span>
    @for (person of people; track person.id) {
        <durusu-option [value]="person.id">{{ person.name }}</durusu-option>
    }
    <div selectFooter>
        <button type="button" (click)="reviewers.set([])">Clear</button>
    </div>
</durusu-select>
```

**`showSelectAll`**, with `multiple`, puts a "Select all" box at the top of the panel. It chooses every option that can be chosen, or none of them, and is mixed while some are chosen. Ctrl+A in the list does the same.

## A native select

`nativeSelect` on a `<select>` draws the same box and chevron, in a field, in an input group or on its own. The browser draws the list, so a phone shows its own picker, and the form posts without script. Use it for a plain list of names; use `<durusu-select>` for icons, descriptions, a header, or several values shown in the field.

```html
<durusu-field>
    <label fieldLabel>Role</label>
    <select nativeSelect formControlName="role">
        <option value="" disabled>Choose a role</option>
        <option value="admin">Administrator</option>
        <option value="editor">Editor</option>
    </select>
    <durusu-hint>What they can change.</durusu-hint>
</durusu-field>
```

| Input              | Type         | Default               | Notes                                                                |
| ------------------ | ------------ | --------------------- | -------------------------------------------------------------------- |
| `id`               | `string`     | generated             | The element's ID, which the label points at. Empty, it is generated. |
| `disabled`         | `boolean`    | `false`               | When no form says so. The directive owns the element's `disabled`.   |
| `showErrors`       | `ShowErrors` | config → forms config | When an invalid select shows its errors.                             |
| `aria-describedby` | `string`     | —                     | Read before the field's hints or errors.                             |

- It is the browser's control: `value`, `required`, `multiple`, `size`, `<optgroup>` and the `change` event are the element's own. Signal, reactive and template-driven forms bind to it as to any `<select>`, with `[ngValue]` for objects.
- An option that is `disabled` with an empty `value` is drawn as a placeholder.
- A label in an input group rests over it while the option chosen has no text.
- With `multiple`, or a `size` over 1, it shows its rows in the box, with no chevron.
- Its box takes the field's `size`, or else `provideSelectConfig({ size })`, and its colours are the select's tokens. In forced colours the browser draws the arrow.

It is exported as `nativeSelect`, with `element`, `empty()`, `focused()`, `disabled()`, `errorState()` and `focus()`. Import `NativeSelect`, or `SelectModule`.

## Motion

The panel enters with a fade and a 4px rise from the field, in 200ms and `easing-enter`, and leaves with a fade, in 150ms and `easing-exit`. There is no zoom, since a scaled panel is drawn resampled and its hairline and text blur. The chevron turns in 150ms. Reduced motion keeps the fades and drops the rise; disabled motion drops both.

## Accessibility

- The select is a `combobox` with `aria-haspopup="listbox"`, `aria-expanded`, and `aria-controls` while open. The panel's list is a `listbox`, `aria-multiselectable` when `multiple`.
- Inside a field, the field's label names the select and its list through `aria-labelledby`, and its hints or errors describe it. Outside one, set `aria-label`; in development the select warns when it has no name.
- `aria-required`, `aria-invalid`, `aria-disabled` and `aria-busy` follow its state.

## Configuration

```ts
providers: [
    provideSelectConfig({ showClear: true, showErrors: 'dirty' }),
    provideSelectLabels({
        clear: 'Effacer',
        loading: 'Chargement…',
        empty: 'Aucune option',
        selectAll: 'Tout sélectionner',
        more: (count) => `+${count} autres`
    })
];
```

| Config       | Default     |
| ------------ | ----------- |
| `panelClass` | none        |
| `showClear`  | `false`     |
| `showErrors` | `'touched'` |

| Label       | Default                   |
| ----------- | ------------------------- |
| `clear`     | `'Clear selection'`       |
| `loading`   | `'Loading…'`              |
| `empty`     | `'No options'`            |
| `selectAll` | `'Select all'`            |
| `more`      | `` (n) => `+${n} more` `` |

The words are their own provider, so a language's changes them alone. Inputs win over both.

## Theming

The trigger sits in the field and takes its type, colour and box; the panel renders in a body-level overlay. `select-overrides()` writes onto the selector it is in, not into `.duc-select`: a scope around the field reaches the trigger, and `:root` or the pane's `panelClass` reaches the panel.

```scss
@use '@durusu/ui' as durusu;

.brand-pane {
    @include durusu.select-overrides(
        (
            panel-border-radius: durusu.token(radius-2xl),
            panel-elevation-shadow: durusu.token(elevation-4),
        )
    );
}
```

An unknown token fails the build and lists the valid ones. The rows are the option's tokens: see OPTION.md.

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

Each token is a `--duc-select-*` property, which you can also set directly. All styles sit in `@layer durusu.components`, so unlayered app CSS wins without `!important`.

The panel is an overlay surface, `surface-overlay`, with a 1px `outline-subtle` hairline over a subtle `elevation-2`, as the other pop-up panels. The chevron sits in the middle of the box, not on the text's line, by the field's `--duc-field-text-offset`.

## Files

| File                  | What it holds                                                       |
| --------------------- | ------------------------------------------------------------------- |
| `select.ts`           | `Select`                                                            |
| `select.html`         | The trigger, and the panel's template                               |
| `select-trigger.ts`   | `SelectTrigger`, `SelectTriggerContext`                             |
| `select-slots.ts`     | `SelectHeader`, `SelectFooter`                                      |
| `select.scss`         | The trigger's and the panel's styles, in `@layer durusu.components` |
| `_select-tokens.scss` | `all-tokens()`, from the design's spec                              |
| `_select-theme.scss`  | `overrides()`, forwarded as `select-overrides()`                    |
| `native-select.ts`    | `NativeSelect`                                                      |
| `native-select.scss`  | The native select's styles                                          |
| `select-types.ts`     | `SelectChange`, `SelectCloseReason`, `SelectCompareFn`              |
| `select-config.ts`    | `provideSelectConfig()`, `provideSelectLabels()`                    |
| `select-errors.ts`    | Development messages                                                |
| `select-module.ts`    | `SelectModule`                                                      |
