# Durusu UI — Input group

One box round a control and what sits with it: icons, text, buttons, a label that floats, rows above or below, and further controls. What the group holds shows in the order it is written.

An input on its own needs no group: `durusuInput` draws its own box. Reach for the group when the box holds more than the bare control.

```html
<durusu-field>
    <label fieldLabel>Search people</label>
    <durusu-input-group>
        <svg inputGroupAddon aria-hidden="true">…</svg>
        <input durusuInput #search="durusuInput" type="search" />
        <button durusuIconButton inputGroupAddon size="small" [inputClear]="search">…</button>
    </durusu-input-group>
</durusu-field>

<durusu-input-group dividers="full">
    <span inputGroupAddon>https://</span>
    <input durusuInput aria-label="Website" />
    <span inputGroupAddon>.com</span>
    <button durusuButton="filled">Check</button>
</durusu-input-group>
```

```ts
import { InputGroup, InputGroupAddon } from '@durusu/ui/input-group';
```

Import the standalone pieces you use, or `InputGroupModule` for both.

## Who draws the box

| Where the control is written | Who draws the box       |
| ---------------------------- | ----------------------- |
| On its own                   | The control             |
| In a `<durusu-input-group>`  | The group, round it all |

In a `<durusu-field>`, the field names the group, describes it with its hints and errors, and lays it out as it does any control. The field takes the group's error state: the group is invalid when any control in it is.

## API

### `InputGroup`

Selector `durusu-input-group`, exported as `durusuInputGroup`.

| Input           | Type                             | Default           | Notes                                                                          |
| --------------- | -------------------------------- | ----------------- | ------------------------------------------------------------------------------ |
| `size`          | `'small' \| 'medium' \| 'large'` | config → `medium` | Height of the box. Unset, the size of the field round it, then the config.     |
| `disabled`      | `boolean`                        | `false`           | Disables every control in the group.                                           |
| `dividers`      | `'none' \| 'full'`               | `'none'`          | `full`: a line between what the group holds, and a tint under what only shows. |
| `labelPosition` | `'edge' \| 'inside'`             | config → `edge`   | Where a label written in the group floats.                                     |
| `floatLabel`    | `'auto' \| 'always'`             | config → `auto`   | `always` keeps the label floated, so a placeholder shows.                      |

`focus(options?)` focuses the first control that isn't disabled. `focused`, `disabled` and
`errorState` read back as signals.

### `InputGroupAddon`

Selector `[inputGroupAddon]`. An icon, text, a small button, a spinner, a checkbox or a radio in the box.

| Input   | Type                                       | Default  | Notes                                                     |
| ------- | ------------------------------------------ | -------- | --------------------------------------------------------- |
| `align` | `'inline' \| 'block-start' \| 'block-end'` | `inline` | In the control's row, or a row of its own above or below. |

### Also exported

- `provideInputGroupConfig({ size, labelPosition, floatLabel })` sets the defaults. Nested providers merge with their parents.
- `connectToInputGroup(control)` connects a control of your own to the group round it, and returns the group's context, or `null` outside a group. The group places the value of a control written directly in it, and leaves room for a label inside the box. `InputGroupControl` is what the control reports, and `InputGroupContext` what it gets back.
- `InputGroupModule`, and the types `InputGroupAddonAlign`, `InputGroupLabelPosition` and `InputGroupFloatLabel`.

## What the group holds

Everything is a direct child of the group, written in the order it should show.

| Child                                                                         | What it is                                                          |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `<input durusuInput>`, `<textarea>`                                           | A control. It gives up its own box and takes the room that is left. |
| `<durusu-select>`, `<durusu-combobox>` and the library's other field controls | The same.                                                           |
| `[inputGroupAddon]`                                                           | An icon, text or a small button beside the control.                 |
| `<button durusuButton>` with no addon                                         | A full-size button that fills its end of the box.                   |
| `<label fieldLabel>`                                                          | A label that floats, written just before the control it names.      |

An addon written before the control sits at the start of the box, and one written after it at the end. Tab order is the order written. A press on an addon that only shows something, such as an icon or a unit, focuses the control.

Use a small icon button (`size="small"`) as an addon, so it fits the box at every size.

## A label in the box

A `<label fieldLabel>` written in the group rests over its empty control in the placeholder's colour, and floats once the control has focus or a value.

```html
<durusu-field>
    <durusu-input-group labelPosition="inside">
        <label fieldLabel>Email</label>
        <input durusuInput type="email" />
    </durusu-input-group>
    <durusu-error>Enter a valid address.</durusu-error>
</durusu-field>
```

- `labelPosition="edge"` floats it onto the box's edge, which it cuts a gap in. The gap is cut out of the edge itself, so the label has no ground of its own and the box can sit on any: a page, a card, a tinted section.
- `labelPosition="inside"` floats it above the value, in a taller box.

A label never runs past its box. At rest it is capped to the control it rests over, and floated to the box from where it starts. Past that it ends in an ellipsis, the gap is as wide as what shows, and a required control keeps its asterisk. Keep labels short all the same: a cut label says less.

The group measures its label after each render to place the gap and the cap. Before it has, as in a page rendered on the server, the gap is painted in the box's `container-color` instead.

Write the label just before its control: it floats from where it is written. A label that should never move goes above the group instead, as the field's label. The group warns in development when a label is misplaced, and when an addon with `align="block-start"` sits over it.

## Several controls

A group may hold more than one control. It is then a `group`, named by the field's label, and each control after the first needs its own `aria-label`. The group warns in development when one has none.

```html
<durusu-field>
    <label fieldLabel>Price range</label>
    <durusu-input-group dividers="full">
        <input durusuInput inputmode="decimal" placeholder="Least" />
        <input durusuInput inputmode="decimal" placeholder="Most" aria-label="Highest price" />
    </durusu-input-group>
</durusu-field>
```

## Rows round a text area

An addon with `align="block-start"` or `"block-end"` is a row as wide as the box, above or below the control.

```html
<durusu-input-group>
    <textarea durusuInput aria-label="Message"></textarea>
    <div inputGroupAddon align="block-end">
        <button durusuIconButton size="small" aria-label="Attach a file">…</button>
        <button durusuButton="filled" size="small">Send</button>
    </div>
</durusu-input-group>
```

## Accessibility

- The group adds no role round one control with nothing to operate beside it. Round several controls, or a control with a button beside it, it is a `group` named by the label of the field it sits in or the label written in it, so a button such as "One more" is read with what it acts on.
- Every control needs a name: the field's label or a label in the group names the first, and`aria-label` names the others and any control with no label.
- M ark an icon that only decorates `aria-hidden="true"`, and give an icon button an `aria-label`.
- The field's hints and errors describe every control in the group.
- The focus edge shows on the box while a control in it has focus. A button in the box shows its own focus ring.

## Theming

The box is drawn from the field's tokens, so a group, a lone input and every other box share one edge, ground and corner. Set them with `field-overrides()`. The group's own tokens are in [TOKENS.md](./TOKENS.md), set with `input-group-overrides()`.
