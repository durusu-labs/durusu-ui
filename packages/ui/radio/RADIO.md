# Durusu UI — Radio

`<durusu-radio-group>` picks exactly one of a short list: it holds `<durusu-radio-button>`s, one of which is selected, and its value is the selected button's. A native `<input type="radio">` does the work under each button, so the arrow keys, labels, forms and screen readers behave as they do on any radio button. Project each label; it is wired to the input for you and is part of the target.

```html
<span id="size-label">Size</span>
<durusu-radio-group aria-labelledby="size-label" [(value)]="size">
    <durusu-radio-button value="s">Small</durusu-radio-button>
    <durusu-radio-button value="m">Medium</durusu-radio-button>
</durusu-radio-group>

<durusu-radio-group formControlName="delivery" required aria-labelledby="delivery-label">
    …
</durusu-radio-group>
```

```ts
import { RadioButton, RadioGroup } from "@durusu/ui/radio";
```

Import the standalone `RadioGroup` and `RadioButton`, or `RadioModule`, which brings both.

Offer two to six options; more is a select. Select one by default, unless "no choice" means something. Stack the options, and go horizontal only for two or three short labels.

## `<durusu-radio-group>`

| Input                 | Type                  | Default          | Notes                                                                        |
| --------------------- | --------------------- | ---------------- | ---------------------------------------------------------------------------- |
| `value`               | `unknown`, two-way    | `null`           | `[(value)]`. The button whose `value` equals it is selected.                 |
| `name`                | `string`              | generated        | Every button's input shares it. Unset, `null` or empty, one is generated.    |
| `compareWith`         | `(a, b) => boolean`   | `===`            | For objects fetched again from a server: match them by ID.                   |
| `disabled`            | `boolean`             | `false`          | Disables every button. Also set by a disabled form control.                  |
| `required`            | `boolean`             | `false`          | A button must be selected: each input `required`, the group `aria-required`. |
| `disabledInteractive` | `boolean`             | config → `false` | For every button that does not set its own.                                  |
| `labelPosition`       | `'after' \| 'before'` | `'after'`        | For every button that does not set its own.                                  |
| `errorState`          | `boolean`             | the form's       | Forces the invalid look, and `aria-invalid`, on or off.                      |
| `showErrors`          | `ShowErrors`          | forms config     | When an invalid group shows it: `touched`, `dirty`, `submitted`.             |
| `aria-labelledby`     | `string`              | —                | What names the group; a field's label follows it.                            |
| `aria-describedby`    | `string`              | —                | What describes the group; a field's hints or errors follow it.               |

| Output / member   | Notes                                                             |
| ----------------- | ----------------------------------------------------------------- |
| `selectionChange` | `RadioChange` `{ source, value }`, for the user's selection only. |
| `valueChange`     | From the two-way `value`, for any change, a form write included.  |
| `selected`        | Signal: the selected button, or `null`.                           |
| `errorState`      | Signal: whether the group shows as invalid now.                   |

`exportAs: 'durusuRadioGroup'`. The group is `role="radiogroup"`: name it after its visible label with a [field](#in-a-field), with `aria-labelledby`, or with `aria-label`. In dev mode a group with neither logs a warning.

## `<durusu-radio-button>`

| Input                 | Type                  | Default           | Notes                                                                                    |
| --------------------- | --------------------- | ----------------- | ---------------------------------------------------------------------------------------- |
| `value`               | `unknown`             | —                 | The group's value when this button is selected. Give each a distinct one.                |
| `checked`             | `boolean`, two-way    | `false`           | Standalone, its state. In a group, see [Selecting in code](#selecting-in-code).          |
| `disabled`            | `boolean`             | `false`           | This button; a disabled group disables it too.                                           |
| `required`            | `boolean`             | `false`           | This button; a required group requires it too.                                           |
| `disabledInteractive` | `boolean`             | group → config    | Its own wins.                                                                            |
| `labelPosition`       | `'after' \| 'before'` | group → `'after'` | Its own wins. Logical: it follows the direction.                                         |
| `name`                | `string`              | —                 | Standalone; a group's name wins.                                                         |
| `id`                  | `string`              | generated         | The host's; the input's is this plus `-input`. Unset, `null` or empty, one is generated. |
| `tabIndex`            | `number`              | `0`               | When it is the group's tab stop. A static `tabindex` on the host is read as the default. |
| `aria-label`          | `string`              | —                 | Moved to the input.                                                                      |
| `aria-labelledby`     | `string`              | —                 | Moved to the input.                                                                      |
| `aria-describedby`    | `string`              | —                 | Moved to the input: a description under the label.                                       |

| Output / method   | Notes                                                        |
| ----------------- | ------------------------------------------------------------ |
| `change`          | `RadioChange`, for the user's selection of this button only. |
| `checkedChange`   | From the two-way `checked`, for any change.                  |
| `focus(options?)` | Focuses the input.                                           |

`exportAs: 'durusuRadioButton'`. The input's `value` attribute, for native submission, is written for a string or number value. `checked` is a model, so with strict templates bind it, `[checked]="true"`, rather than writing a bare attribute.

A `(click)` on the host fires once per click, from the mark or the label. On a selection the group and the form control take the value first, so the button's `change`, then the group's `selectionChange`, already see it in both. A `(selectionChange)` listener that sets the group's value back leaves every input showing it. A button whose value is `null` is selected while the group's value is `null`, its default, and after a form `reset()`.

In dev mode, a button without a `value` selected in a group warns (every such button reads `undefined`, so selecting one selects them all), and so do buttons of one group sharing a value.

### Anatomy

- **Group**: the `radiogroup`, named by its label. Its rows sit 12px apart.
- **Mark**: the 20px ring (24px), `radius-full`, with a 2px edge.
- **Dot**: the selected glyph, 8px across.
- **Label**: after the mark, 8px from it, in `body-medium`. It takes clicks too.

The mark is drawn as one SVG: the fill, the edge, the overlay and the dot are circles centred on its centre, by percentage, with no offsets. Nothing in it is laid out or snapped to the pixel grid on its own, so the dot sits in the exact centre at any `mark-size` and `dot-size`, at any zoom and pixel ratio, wherever the mark lands, in either direction, and all through its move, which scales it about that same centre. It is vector at every scale, so it is as crisp at rest as the edge.

Each row is at least 1.5rem (24px) tall, and the input over the mark is the hit area: 1.5rem centred on the mark, and 2.75rem (44px) on a touch screen. It overhangs the mark without taking space. A long label wraps inside the button's parent, breaking a word too long for the line, and the mark stays beside its first line.

### States

The radio takes the checkbox's treatment; only the shape differs.

| State          | Mark                                                                                                    | Dot                                        |
| -------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Unselected     | `surface`, with an `outline` edge                                                                       | —                                          |
| Hover          | the edge turns `primary`, the mark takes `primary` at `opacity-hover`                                   | —                                          |
| Pressed        | as hover, at `opacity-press`                                                                            | —                                          |
| Selected       | solid `primary`; hover and press tint it in `on-primary`                                                | `on-primary`                               |
| Keyboard focus | a 2px `primary` ring, 2px out, on the mark alone                                                        | —                                          |
| Invalid        | an unselected mark's edge, and its hover, turn `danger`                                                 | —                                          |
| Disabled       | edge `on-surface` at `opacity-disabled-content`; selected, `on-surface` at `opacity-disabled-container` | `on-surface` at `opacity-disabled-content` |

A press beats hover. A selected mark stays `primary` when invalid: selected always means primary, and the message under the group says what is wrong. A disabled button takes no overlay, and its label fades to `on-surface` at `opacity-disabled-content`.

## Selecting in code

Set the group's `value`, or a button's `checked`. Neither is the user's: no `change` or `selectionChange` is emitted and the form control is not told, as with any value set in code; `valueChange` and `checkedChange` still fire for two-way bindings.

In a group, setting a button's `checked` (a binding such as `[checked]="true"`, or code) selects it, and unchecking the selected one clears the group's value; otherwise `checked` follows the group's value. If the group's value and a button's `checked` change at once, the value wins. `[checked]="true"` on a button selects it when the group starts, over the group's initial value.

## Forms

The group is the form control, reactive or template-driven. A written value shows at once; a selection marks the control dirty; the control is touched when an input loses focus. With `required`, Angular's own `RequiredValidator` attaches to the group and the control is invalid until a button is selected.

Values are matched with `===`. When they are objects, a list fetched again or a form patched with a copy holds the same choice as a different object, so give the group a `compareWith`: `[compareWith]="sameId"` with `sameId = (a, b) => a?.id === b?.id`.

In a native `<form>` the selected input is submitted under the group's `name`, with a string or number value. Each input carries the selection as its `checked` attribute too, so the form's own reset leaves the buttons as the group has them; clear the value to clear the selection. Give each group its own name, or none: the browser keeps one selection per name in a form, and in dev mode a group whose name a radio outside it shares logs a warning.

```html
<span id="plan-label">Plan</span>
<durusu-radio-group
    [formControl]="plan"
    required
    aria-labelledby="plan-label"
    aria-describedby="plan-error"
>
    …
</durusu-radio-group>
<p id="plan-error">Choose a plan.</p>
```

The invalid look and `aria-invalid` follow `showErrors`, so a required group is not announced invalid before its errors show; `errorState` forces them on or off.

## Standalone buttons

Without a group, buttons sharing a `name` in the same form, or in none, act as one, as native radios do: selecting one, by the user or by its `[checked]` binding, deselects the others. A user's selection deselects them at once; one set in code, on the next render. Bind each button's `[(checked)]`, and wrap them in an element with `role="radiogroup"` and a name. Groups keep their own buttons in step, so same-named groups in different forms stay apart, and buttons without a name leave each other alone.

## Keyboard

One tab stop per group: the selected button, else the first one not natively disabled (an interactive disabled one counts). The arrow keys move and select, wrapping at the ends, skipping natively disabled buttons, as native radios do; Space selects the focused button. An arrow key onto an interactive disabled button moves focus to it and selects nothing: its click is cancelled, so the selection stays.

## Disabled

`disabled` takes a button out of the tab order and the arrow keys. With `disabledInteractive` it stays focusable and hoverable, marked `aria-disabled`, so screen readers still find it and a description or a tooltip can say why; selecting it does nothing.

## Motion

| Change                | What moves                                                                        |
| --------------------- | --------------------------------------------------------------------------------- |
| unselected → selected | the fill comes in over 150ms; the dot grows in on `easing-overshoot`              |
| selected → unselected | the fill goes; the dot shrinks on `easing-move`, which never overshoots past zero |

The hover and press overlay fades in 80ms on `linear`. Under reduced motion the system durations shorten, and with motion disabled everything is instant. A state shown on first render does not animate.

## In a field

Put the group in a [`<durusu-field>`](../field/FIELD.md) to give it a visible label, hints and errors, such as a required error. It connects to the field by itself: the group is named by the field's label and described by its hints or errors, the asterisk following `required`, and a click on the label focuses the selected button. For a question that several controls answer, gather the fields in a `<fieldset fieldSet>` with a `<legend fieldLegend>`. Its own `aria-labelledby` and `aria-describedby` come first.

```html
<durusu-field>
    <label fieldLabel>Delivery</label>
    <durusu-radio-group formControlName="delivery" required>…</durusu-radio-group>
    <durusu-error>Choose how we deliver.</durusu-error>
</durusu-field>
```

## Accessibility

- Native radios in a `role="radiogroup"`, each labelled by its projected text through `for`. Name the group with `aria-labelledby` or `aria-label`.
- With no projected label, name each button with `aria-label` or `aria-labelledby`; the empty label takes no space. In dev mode a group or a button with no name logs a warning.
- `aria-label`, `aria-labelledby` and `aria-describedby` on a button move to its input, as static attributes or input bindings (`[aria-describedby]="hintId"`). An `[attr.aria-*]` binding on the button's host is overwritten and reaches neither element. On the group, which has no input, any attribute stays on the `radiogroup`.
- `aria-invalid` on the group and each input follows `errorState`. Point the group's `aria-describedby` at the message. `required` sets `aria-required` on the group, `disabled` `aria-disabled`.
- The focus ring shows for keyboard focus only (`:focus-visible`); focus is not moved when the value changes in code.
- Forced colours: a `Highlight` disc with a `HighlightText` dot when selected, `CanvasText` edges, a `Highlight` focus ring and hover edge, `GrayText` when disabled. These win over any theme override.

## Configuration

```ts
import { provideRadioConfig } from "@durusu/ui/radio";

providers: [provideRadioConfig({ disabledInteractive: true })];
```

| `RadioConfig`         | Default |
| --------------------- | ------- |
| `disabledInteractive` | `false` |

Nested providers merge over the ones above them, key by key, and a group's or a button's own inputs win over both.

## Theming

```scss
@use "@durusu/ui" as durusu;

.presence {
    @include durusu.radio-overrides(
        (
            checked-background-color: durusu.token(success),
            dot-background-color: durusu.token(on-success),
            group-gap: 16px,
        )
    );
}
```

`radio-overrides()` writes the tokens on the rule you include it in, not on a radio inside it, and they inherit: put the class on a button, a group or any ancestor, and `group-gap` reaches the group itself. An unknown token fails the build and lists the valid ones. There are no colour variants: selected is always `primary` unless a theme says otherwise.

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

The dot is centred whatever the sizes. Its edge is sharpest at 1x when `mark-size` and `dot-size` are both even or both odd, as the defaults are (20px and 8px); otherwise it falls on half pixels and is anti-aliased softer, still centred.

Each token is a `--duc-radio-*` property, which you can also set directly. All styles sit in `@layer durusu.components`, so unlayered app CSS wins without `!important`.

## With Tailwind

With `@durusu/ui/tailwind` loaded, utilities resolve to Durusu tokens, so utilities and the radio follow the same theme and mode.

- **Lay out the group with utilities.** It is a column; `flex-row` and `gap-*` on it lay it out in a line, and the arrow keys still move between its buttons.
- **Type utilities on a button reach its label**: it inherits the host's font. `ps-7` (the mark and the gap, 28px) lines a description up under the label.
- **Prefer inputs to classes.** `labelPosition="before"` swaps the mark and label inside; `flex-row-reverse` on a button reaches neither. `disabled` disables; `opacity-*` only looks it.
- **Reach the tokens as arbitrary properties** on the group or an ancestor: `class="[--duc-radio-checked-background-color:var(--durusu-sys-success)]"`.

## Files

| File                 | What it holds                                      |
| -------------------- | -------------------------------------------------- |
| `radio.ts`           | `RadioGroup` and `RadioButton`                     |
| `radio.html`         | The input, the drawn mark (one SVG) and the label  |
| `radio.scss`         | The styles, in `@layer durusu.components`          |
| `_radio-tokens.scss` | `all-tokens()`, from the design's spec             |
| `_radio-theme.scss`  | `overrides()`, forwarded as `radio-overrides()`    |
| `radio-types.ts`     | Label positions, the change event, the group token |
| `radio-config.ts`    | `provideRadioConfig()`                             |
| `radio-errors.ts`    | Development messages                               |
| `radio-module.ts`    | `RadioModule`                                      |
