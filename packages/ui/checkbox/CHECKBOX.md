# Durusu UI — Checkbox

`<durusu-checkbox>` turns one option on or off, or picks several from a list: checked, unchecked
or indeterminate. A native `<input type="checkbox">` does the work underneath, so forms, Space,
labels and screen readers behave as they do on any checkbox. Project the label; it is wired to
the input for you and is part of the target.

```html
<durusu-checkbox [(checked)]="updates">Send me updates</durusu-checkbox>

<durusu-checkbox formControlName="terms" required>I accept the terms</durusu-checkbox>
```

```ts
import { Checkbox } from '@durusu/ui/checkbox';
```

Import the standalone `Checkbox`, or `CheckboxModule`, which also brings the
[pseudo checkbox](#pseudo-checkbox).

Write the label as a positive statement ("Send me updates", not "Don't send me updates"). For a
setting that applies at once, use the switch; a checkbox suits choices confirmed with a
Save or Submit.

## `<durusu-checkbox>`

| Input                 | Type                  | Default             | Notes                                                            |
| --------------------- | --------------------- | ------------------- | ---------------------------------------------------------------- |
| `checked`             | `boolean`, two-way    | `false`             | `[(checked)]`.                                                   |
| `indeterminate`       | `boolean`, two-way    | `false`             | A dash, read as "mixed". A click, Space or `toggle()` clears it. |
| `disabled`            | `boolean`             | `false`             | Also set by a disabled form control.                             |
| `disabledInteractive` | `boolean`             | config → `false`    | Disabled but focusable and hoverable, marked `aria-disabled`.    |
| `required`            | `boolean`             | `false`             | Must be checked: the form value must equal `trueValue`.          |
| `errorState`          | `boolean`             | the form's          | Forces the invalid look, and `aria-invalid`, on or off.          |
| `showErrors`          | `ShowErrors`          | forms config        | When an invalid box shows it: `touched`, `dirty`, `submitted`.   |
| `labelPosition`       | `'after' \| 'before'` | `'after'`           | Logical: it follows the direction.                               |
| `clickAction`         | `'toggle' \| 'noop'`  | config → `'toggle'` | `noop`: a click changes nothing; see [Controlled](#controlled).  |
| `trueValue`           | `unknown`             | `true`              | The form value when checked.                                     |
| `falseValue`          | `unknown`             | `false`             | The form value when unchecked.                                   |
| `name`                | `string`              | —                   | The input's `name`.                                              |
| `value`               | `string`              | —                   | The input's `value` attribute, for native submission.            |
| `id`                  | `string`              | generated           | The host's; the input's is this plus `-input`.                   |
| `tabIndex`            | `number`              | `0`                 | A static `tabindex` on the host is read as the default.          |
| `aria-label`          | `string`              | —                   | Moved to the input.                                              |
| `aria-labelledby`     | `string`              | —                   | Moved to the input.                                              |
| `aria-describedby`    | `string`              | —                   | Moved to the input.                                              |
| `aria-controls`       | `string`              | —                   | Moved to the input: the region the checkbox shows or hides.      |
| `aria-expanded`       | `boolean`             | —                   | Moved to the input; set only when it discloses a region.         |
| `aria-owns`           | `string`              | —                   | Moved to the input.                                              |

`checked` and `indeterminate` are models, so with strict templates bind them, `[checked]="true"`,
rather than writing a bare attribute.

| Output                | Payload          | Notes                                                                                 |
| --------------------- | ---------------- | ------------------------------------------------------------------------------------- |
| `change`              | `CheckboxChange` | `{ source, checked, value }`, for the user's clicks and Space only; none with `noop`. |
| `toggleChange`        | `void`           | The user activated the box, whether or not it then changes; the cue under `noop`.     |
| `checkedChange`       | `boolean`        | From the two-way `checked`, for any change.                                           |
| `indeterminateChange` | `boolean`        | From the two-way `indeterminate`.                                                     |

| Method            | Notes                                                                                                                  |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `toggle()`        | Checks, unchecks, or checks from indeterminate; works while disabled; no `change`. Updates the form, marking it dirty. |
| `focus(options?)` | Focuses the input.                                                                                                     |

`errorState` is also readable, as a signal: whether the box shows as invalid now.
`exportAs: 'durusuCheckbox'`.

A `(click)` on the host fires once per click, from the box or the label. A click on a link or
control inside the label reaches the host as it is, and checks nothing. If a `(change)` listener
sets `checked` back, the input shows what the checkbox holds.

### Anatomy

- **Mark**: the 20px box (20px), `radius-sm`, with a 2px edge.
- **Tick or dash**: the glyph inside, drawn as a 2px stroke with round ends.
- **Label**: after the box, 8px from it, in `body-medium`. It takes clicks too.

The row is at least 1.5rem (24px) tall, and the input
over the box is the hit area: 1.5rem centred on the box, and 2.75rem (44px) on
a touch screen. It overhangs the box without taking space. A long label wraps inside the
checkbox's parent, breaking a word too long for the line, and the box stays beside its first
line.

### States

| State                  | Box                                                                                                   | Glyph                                      |
| ---------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Unchecked              | `surface`, with an `outline` edge                                                                     | —                                          |
| Hover                  | the edge turns `primary`, the box takes `primary` at `opacity-hover`                                  | —                                          |
| Pressed                | as hover, at `opacity-press`                                                                          | —                                          |
| Checked, indeterminate | solid `primary`; hover and press tint it in `on-primary`                                              | `on-primary`                               |
| Keyboard focus         | a 2px `primary` ring, 2px out, on the box alone                                                       | —                                          |
| Invalid                | the empty box's edge, and its hover, turn `danger`                                                    | —                                          |
| Disabled               | edge `on-surface` at `opacity-disabled-content`; filled, `on-surface` at `opacity-disabled-container` | `on-surface` at `opacity-disabled-content` |

A press beats hover. A filled box stays `primary` when invalid: checked always means primary,
and the message under the box says what is wrong. A disabled box takes no overlay, and its label
fades to `on-surface` at `opacity-disabled-content`.

## Indeterminate

Set `indeterminate` on the parent of a group whose children are partly chosen. Only the parent
sets it, never a click: a click on it, or Space, checks the box, whatever `checked` was
underneath, and clears the dash, as does `toggle()`. Nothing else clears it: a form write or a
change of `checked` leaves the dash to its binding.

```html
<durusu-checkbox
    [checked]="allSelected()"
    [indeterminate]="someSelected()"
    (change)="selectAll($event.checked)"
>
    All toppings
</durusu-checkbox>
```

## Forms

Works with reactive and template-driven forms. A checked box writes `trueValue`, an unchecked one
`falseValue`. With `required`, or a `requiredTrue` validator, the control is invalid until the
box is checked, also when `trueValue` changes later. A written value shows at once; the dash
stays with whoever binds `[indeterminate]`. The control is touched when the input loses focus,
and nothing is emitted as it loads.

In a native `<form>` a checked box is submitted under its `name`, with its `value` or `on`. The
input carries the state as its `checked` attribute too, so the form's own reset leaves the box
as it is; set `checked` to change it.

```html
<durusu-checkbox [formControl]="newsletter" trueValue="yes" falseValue="no">
    Newsletter
</durusu-checkbox>
```

Groups stack vertically, 12px between rows, and take the field's label and message.
Point the box's `aria-describedby` at the message.

## Controlled

With `clickAction="noop"`, a click or Space changes nothing and emits no `change`; the form is
left alone. `toggleChange` fires instead, and the owner sets `[checked]` itself, for a box that
must ask first, or that a server decides. `toggle()` still works.

```html
<durusu-checkbox clickAction="noop" [checked]="approved()" (toggleChange)="requestApproval()">
    Approved
</durusu-checkbox>
```

## Disabled

`disabled` takes the box out of the tab order. With `disabledInteractive` it stays focusable and
hoverable, marked `aria-disabled`, so screen readers still find it and a tooltip can say why;
clicks and Space do nothing.

## Motion

| Change                    | What moves                                                                      |
| ------------------------- | ------------------------------------------------------------------------------- |
| unchecked → checked       | the fill comes in over 150ms; the tick draws from its short arm                 |
| checked → unchecked       | the fill goes; the tick fades over half the step, and undraws after             |
| checked → indeterminate   | one shape turning: the tick turns 45° on and fades, the dash turns in from −45° |
| indeterminate → checked   | the reverse: the dash turns away, the tick turns back in, already drawn         |
| unchecked ↔ indeterminate | the dash grows from, or shrinks to, its centre                                  |

The glyph moves on `easing-overshoot`, as a small confirmation; the fill and edge on
`easing-move`, and the hover and press overlay fades in 80ms on `linear`. It is
CSS only: each state poses the hidden glyphs where the next move starts. Under reduced motion the
system durations shorten, and with motion disabled everything is instant. A state shown on first
render does not animate.

## In a field

Put the checkbox in a [`<durusu-field>`](../field/FIELD.md) to give it a visible label, hints and
errors, such as a required-terms error. It connects to the field by itself: the field's `<label fieldLabel>` points at the checkbox's input, beside its own label, and the field's hints or errors describe it, the asterisk following `required`. Its own `aria-labelledby` and
`aria-describedby` come first.

```html
<durusu-field>
    <label fieldLabel>Terms</label>
    <durusu-checkbox formControlName="terms">I accept the terms</durusu-checkbox>
    <durusu-error>Accept the terms to go on.</durusu-error>
</durusu-field>
```

## Accessibility

- A native checkbox, labelled by the projected text through `for`; Space toggles it.
  Indeterminate reads as "mixed" through the input's own `indeterminate` state.
- With no projected label, name it with `aria-label` or `aria-labelledby`; the empty label takes
  no space. In dev mode a checkbox with no name at all logs a warning.
- `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-controls`, `aria-expanded` and
  `aria-owns` on the host move to the input, as static attributes or input bindings
  (`[aria-expanded]="open"`). Bind them that way: an `[attr.aria-expanded]` binding on the host
  is overwritten by the checkbox and reaches neither element.
- A checkbox that shows or hides a region ("Show advanced options") names it with
  `aria-controls` and states it with `[aria-expanded]="checked"`.
- `aria-invalid` follows `errorState`, so a required, unchecked box is not announced as invalid
  until its errors show.
- The focus ring shows for keyboard focus only (`:focus-visible`).
- Forced colours: a `Highlight` box with a `HighlightText` glyph, `CanvasText` edges, a
  `Highlight` focus ring and hover edge, `GrayText` when disabled. These win over any theme
  override.

## Pseudo checkbox

Where a row is itself the control and says its own state, a real checkbox would be a second
control inside the first: another stop for focus, another thing announced. An option in a
multiple select is such a row. `<durusu-pseudo-checkbox>` is the checkbox's look with no control
in it.

```html
<durusu-pseudo-checkbox [state]="chosen() ? 'checked' : 'unchecked'" />
```

| Input      | Type                  | Default       | Notes                                               |
| ---------- | --------------------- | ------------- | --------------------------------------------------- |
| `state`    | `PseudoCheckboxState` | `'unchecked'` | `'unchecked'`, `'checked'` or `'indeterminate'`.    |
| `disabled` | `boolean`             | `false`       | The disabled colours. Leave it off in a fading row. |

It is hidden from assistive technology and takes no pointer, so the row's own role, state and
clicks are all there is. It wears the checkbox's classes and is drawn by the same stylesheet,
added to the page once for both, so its glyphs move as the checkbox's do and
`checkbox-overrides()` reaches it. Leave `disabled` off in a row that fades as a whole, or the
box fades twice.

## Configuration

```ts
import { provideCheckboxConfig } from '@durusu/ui/checkbox';

providers: [provideCheckboxConfig({ disabledInteractive: true })];
```

| `CheckboxConfig`      | Default    |
| --------------------- | ---------- |
| `disabledInteractive` | `false`    |
| `clickAction`         | `'toggle'` |

Nested providers merge over the ones above them, key by key, and a checkbox's own inputs win over
both.

## Theming

```scss
@use '@durusu/ui' as durusu;

.sync-settings {
    @include durusu.checkbox-overrides(
        (
            checked-background-color: durusu.token(success),
            mark-color: durusu.token(on-success),
        )
    );
}
```

An unknown token fails the build and lists the valid ones. There are no colour variants: checked
is always `primary` unless a theme says otherwise.

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

Each token is a `--duc-checkbox-*` property, which you can also set directly. All styles sit in
`@layer durusu.components`, so unlayered app CSS wins without `!important`.

## With Tailwind

With `@durusu/ui/tailwind` loaded, utilities resolve to Durusu tokens, so utilities and the
checkbox follow the same theme and mode.

- **Type utilities on the host reach the label**: it inherits the host's font, so
  `class="type-title-small"` restyles it.
- **Prefer inputs to classes.** `labelPosition="before"` swaps the box and label inside;
  `flex-row-reverse` on the host reaches neither. `disabled` disables; `opacity-*` only looks it.
- **Reach the tokens as arbitrary properties** on the checkbox or an ancestor:
  `class="[--duc-checkbox-checked-background-color:var(--durusu-sys-success)]"`.

## Files

| File                    | What it holds                                         |
| ----------------------- | ----------------------------------------------------- |
| `checkbox.ts`           | `Checkbox`                                            |
| `checkbox.html`         | The input, the drawn box and the label                |
| `pseudo-checkbox.ts`    | `PseudoCheckbox`                                      |
| `checkbox.scss`         | Both looks' styles, in `@layer durusu.components`     |
| `_checkbox-tokens.scss` | `all-tokens()`, from the design's spec                |
| `_checkbox-theme.scss`  | `overrides()`, forwarded as `checkbox-overrides()`    |
| `checkbox-types.ts`     | Label positions, click actions, pseudo states, events |
| `checkbox-config.ts`    | `provideCheckboxConfig()`                             |
| `checkbox-errors.ts`    | Development messages                                  |
| `checkbox-module.ts`    | `CheckboxModule`                                      |
