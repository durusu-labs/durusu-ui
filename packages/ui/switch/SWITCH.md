# Durusu UI — Switch

`<durusu-switch>` turns a setting on or off, with immediate effect. A
`<button role="switch">` does the work underneath, so Space and Enter turn it on or off and screen
readers announce a switch. Project the label; it is wired to the button for you, and a click
anywhere on the row, the switch or its label, turns it.

```html
<durusu-switch [(checked)]="notifications">Notifications</durusu-switch>

<durusu-switch formControlName="encryption" required>Encrypt backups</durusu-switch>
```

```ts
import { Switch } from '@durusu/ui/switch';
```

Import the standalone `Switch`, plus `SwitchThumbIcon` and `SwitchTrackIcon` if
you use [icons](#icons); or `SwitchModule`, which brings all three.

The label names the setting, not the state: "Notifications", not "Turn on notifications". A switch
applies at once; if the change waits for a Save button, use a checkbox. A button does not submit
with a native form: the value goes through the forms API.

| For                                       | Use           |
| ----------------------------------------- | ------------- |
| One setting that applies at once          | a switch      |
| Choices confirmed with a Save or a submit | checkboxes    |
| One of several options                    | radio buttons |
| A one-time action: save, send, delete     | a button      |

## `<durusu-switch>`

| Input                 | Type                  | Default             | Notes                                                                                    |
| --------------------- | --------------------- | ------------------- | ---------------------------------------------------------------------------------------- |
| `checked`             | `boolean`, two-way    | `false`             | `[(checked)]`.                                                                           |
| `disabled`            | `boolean`             | `false`             | Also set by a disabled form control.                                                     |
| `disabledInteractive` | `boolean`             | config → `false`    | Disabled but focusable and hoverable, marked `aria-disabled`.                            |
| `required`            | `boolean`             | `false`             | Must be on: the form value must equal `trueValue`.                                       |
| `errorState`          | `boolean`             | the form's          | Forces the invalid look, and `aria-invalid`, on or off.                                  |
| `showErrors`          | `ShowErrors`          | forms config        | When an invalid switch shows it: `touched`, `dirty`, `submitted`.                        |
| `labelPosition`       | `'after' \| 'before'` | `'after'`           | Logical: it follows the direction.                                                       |
| `fullWidth`           | `boolean`             | `false`             | Spans the row, the label growing beside the switch. See [Settings rows](#settings-rows). |
| `clickAction`         | `'toggle' \| 'noop'`  | config → `'toggle'` | `noop`: a click changes nothing; see [Controlled](#controlled).                          |
| `trueValue`           | `unknown`             | `true`              | The form value when on.                                                                  |
| `falseValue`          | `unknown`             | `false`             | The form value when off.                                                                 |
| `name`                | `string`              | —                   | The button's `name`, for code that reads it; a static one leaves the host.               |
| `id`                  | `string`              | generated           | The host's; the button's is this plus `-button`. `null` or empty generates one.          |
| `tabIndex`            | `number`              | `0`                 | A static `tabindex` on the host is read as the default.                                  |
| `aria-label`          | `string`              | —                   | Moved to the button.                                                                     |
| `aria-labelledby`     | `string`              | —                   | Moved to the button.                                                                     |
| `aria-describedby`    | `string`              | —                   | Moved to the button.                                                                     |

`checked` is a model, so with strict templates bind it, `[checked]="true"`, rather than writing a
bare attribute.

| Output          | Payload        | Notes                                                                                                   |
| --------------- | -------------- | ------------------------------------------------------------------------------------------------------- |
| `change`        | `SwitchChange` | `{ source, checked, value }`, for the user's clicks, Space and Enter only; none with `noop`.            |
| `toggleChange`  | `void`         | The user activated the switch, before it changes and whether or not it then does; the cue under `noop`. |
| `checkedChange` | `boolean`      | From the two-way `checked`, for any change.                                                             |

| Method                     | Notes                                                                                      |
| -------------------------- | ------------------------------------------------------------------------------------------ |
| `toggle()`                 | Turns it on or off; works while disabled; no `change`. Updates the form, marking it dirty. |
| `focus(options?, origin?)` | Focuses the button; with an `origin`, through `focusVia` from `@durusu/base/a11y`.         |

`errorState` is also readable, as a signal: whether the switch shows as invalid now.
`exportAs: 'durusuSwitch'`.

A `(click)` on the host fires once per click, from the switch or the label; a click on a link inside
the label reaches it as itself and turns nothing. It also fires on a disabled switch, so to act on
the user's intent, listen to `(toggleChange)`. A `(change)` listener that sets `checked` back leaves
the switch so, but the form already holds the new value: inside a form, revert through the control,
or use `clickAction="noop"`.

### Anatomy

- **Track**: the pill, 36px by 20px, `radius-full`.
- **Thumb**: the 16px disc that slides, 2px in from the track's end.
- **Label**: after the track, 8px from it, in `body-medium`.

The row is at least 1.5rem (24px) tall, and the button's
hit area is 1.5rem centred on the track, 2.75rem (44px) on a touch screen; it
overhangs the track without taking space. The space between the track and the label is the label's
padding, so that the whole row takes a click. A long label wraps inside the switch's parent,
breaking a word too long for the line, and the track stays beside its first line.

The track and the thumb are drawn as one drawing over the track's box, every shape placed from its
centre line, so the thumb sits in the exact vertical centre at any size, zoom, pixel ratio and
position on the page, and while it slides. Nothing is laid out or snapped to the pixel grid on its
own, and the edges are drawn as vector, crisp at every scale.

### States

| State          | Track                                                   | Thumb                                      |
| -------------- | ------------------------------------------------------- | ------------------------------------------ |
| Off            | filled `outline`, which holds 3:1 against the page      | `surface`, at the start                    |
| On             | `primary`                                               | `on-primary`, at the end                   |
| Hover          | a state layer in the thumb's colour at `opacity-hover`  | —                                          |
| Pressed        | as hover, at `opacity-press`                            | —                                          |
| Keyboard focus | a 2px `primary` ring, 2px out, around the track alone   | —                                          |
| Invalid        | an off track turns `danger`; on stays `primary`         | —                                          |
| Disabled       | `on-surface` at `opacity-disabled-container`, on or off | `on-surface` at `opacity-disabled-content` |

A press beats hover, and both tint the track alone: the thumb keeps its colour. The thumb casts a
small shadow, `thumb-elevation-shadow`, the same on and off, tight enough to stay inside the track;
a disabled thumb casts none. On always means primary, and the message under the switch says what is wrong.
A disabled switch takes no state layer; its label fades to `on-surface` at `opacity-disabled-content`,
and the thumb's place still says on or off.

## Settings rows

`fullWidth` spans the row: the label grows beside the switch, and the whole row takes a click. With
`labelPosition="before"` the switch sits at the row's end. Long text wraps; the switch keeps its
size and place.

```html
<durusu-switch fullWidth labelPosition="before" [(checked)]="darkMode">
    Dark mode
</durusu-switch>
```

Everything projected is the label, and so the switch's name. For a row with a description, keep the
description out of the label: name the switch with `aria-labelledby` and describe it with
`aria-describedby`.

```html
<div class="setting">
    <div>
        <p id="sync-label">Sync</p>
        <p id="sync-hint">Keep your files the same on every device.</p>
    </div>
    <durusu-switch aria-labelledby="sync-label" aria-describedby="sync-hint" />
</div>
```

## Forms

Works with reactive and template-driven forms. On writes `trueValue`, off `falseValue`. With
`required`, or a `requiredTrue` validator, the control is invalid until the switch is on, also when
`trueValue` changes later. A switch applies at once, so show an error as it changes, with
`showErrors="dirty"`, not on a submit: for a setting a policy keeps on, say. A written value shows
at once, and nothing is emitted as it loads. The control is touched when the button loses focus.

The switch is a button, so a native `<form>` neither submits nor resets it, whatever its `name`:
read it from the form control or from `checked`.

```html
<durusu-switch [formControl]="encryption" showErrors="dirty" aria-describedby="error">
    Encrypt backups
</durusu-switch>
```

## Controlled

With `clickAction="noop"`, a click, Space or Enter changes nothing and emits no `change`; the form is
left alone. `toggleChange` fires instead, and the owner sets `[checked]` itself, for a switch that
must ask first, or that a server decides. `toggle()` still works.

```html
<durusu-switch clickAction="noop" [checked]="published()" (toggleChange)="requestPublish()">
    Published
</durusu-switch>
```

## Disabled

`disabled` takes the switch out of the tab order. With `disabledInteractive` it stays focusable and
hoverable, marked `aria-disabled`, so screen readers still find it and a tooltip can say why;
clicks, Space and Enter do nothing.

## Icons

An icon in the thumb rides with it. Its value says when it shows: `"checked"` while on,
`"unchecked"` while off, or empty for both.

```html
<durusu-switch>
    <svg switchThumbIcon="checked">…</svg>
    <svg switchThumbIcon="unchecked">…</svg>
    Location
</durusu-switch>
```

An icon in the track sits in the end the thumb leaves, midway in it: a `"checked"` icon at the start
while on, an `"unchecked"` one at the end while off. One per side.

```html
<durusu-switch>
    <svg switchTrackIcon="checked">…</svg>
    <svg switchTrackIcon="unchecked">…</svg>
    Airplane mode
</durusu-switch>
```

Icons are decorative, hidden from assistive technology: the label names the switch. They are three
quarters of the thumb by default (`thumb-icon-size`, `track-icon-size`) and filled in
`currentColor`; set `fill: none` and a `stroke` on a stroked icon. An icon in the thumb takes the
track's colour, `primary` on the `on-primary` thumb and `on-surface-muted` on the `surface` one; an
icon in the track takes the thumb's. The value may be bound, `[switchThumbIcon]="state"`. Put
one icon in each `@if` block: a block with several elements projects into the label. In dev mode, an
icon whose state is not one it shows in logs a warning.

Do not put "On" and "Off" text in the track.

## Motion

The thumb slides over 150ms on `easing-overshoot`, settling as a small confirmation; the
track and the thumb change colour over 150ms on `easing-move`, and the state layer fades in
80ms on `linear`. The slide is a transform along the drawing, so the thumb's centre
line never moves. Under reduced motion the system durations shorten, and with motion disabled
everything is instant. A state shown on first render does not animate.

Right to left, set by a `dir` attribute on the switch or anything above it, the drawing mirrors:
off, the thumb is at the right. Icons are mirrored back, so that they never read backwards. Dragging
the thumb is not supported.

## In a field

Put the switch in a [`<durusu-field>`](../field/FIELD.md) to give it a visible label, hints and
errors. It connects to the field by itself: a `<label fieldLabel>` points at the switch's button, and the field's hints or errors describe it. A switch that labels itself needs no field label: the field then only describes it. Its own `aria-labelledby` and
`aria-describedby` come first.

```html
<durusu-field>
    <durusu-switch formControlName="sync">Sync over mobile data</durusu-switch>
    <durusu-hint>Uses your data plan.</durusu-hint>
</durusu-field>
```

## Accessibility

- A `button` with `role="switch"` and `aria-checked`, labelled by the projected text through `for`;
  Space and Enter turn it on or off. A key held down changes it once.
- With no projected label, name it with `aria-label` or `aria-labelledby`; the empty label takes no
  space. In dev mode a switch with no name at all logs a warning.
- `aria-label`, `aria-labelledby` and `aria-describedby` on the host move to the button, as static
  attributes or input bindings. Bind them that way: an `[attr.aria-label]` binding on the host is
  overwritten by the switch and reaches neither element.
- `aria-invalid` is always written, `"false"` until `errorState`; point `aria-describedby` at the
  error message. `required` sets `aria-required`.
- The focus ring shows for keyboard focus only (`:focus-visible`).
- Forced colours: off is a `Canvas` track edged in `CanvasText` with a `CanvasText` thumb; on is a
  `Highlight` track with a `HighlightText` thumb; disabled is `GrayText`; an invalid off track takes
  a 2px edge. The focus ring and the hover edge are `Highlight`. These win over any theme override.

## Configuration

```ts
import { provideSwitchConfig } from '@durusu/ui/switch';

providers: [provideSwitchConfig({ disabledInteractive: true })];
```

| `SwitchConfig`        | Default    |
| --------------------- | ---------- |
| `disabledInteractive` | `false`    |
| `clickAction`         | `'toggle'` |

Nested providers merge over the ones above them, key by key, and a switch's own inputs win over
both.

## Theming

```scss
@use '@durusu/ui' as durusu;

.calls {
    @include durusu.switch-overrides(
        (
            track-checked-background-color: durusu.token(success),
            thumb-checked-background-color: durusu.token(on-success)
        )
    );
}
```

An unknown token fails the build and lists the valid ones. There are no colour variants: on is
always `primary` unless a theme says otherwise.

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

Four tokens have no value of their own; unset, the stylesheet derives each from the others, so the
switch keeps its shape whatever you change:

- `track-fill-height` is the track's height. A thinner one draws a bar, centred, under the thumb.
- `thumb-border-radius` is concentric with the track: its radius less `thumb-inset`, never more
  than a disc. A `radius-md` track gets a matching rounded-square thumb.
- `thumb-icon-size` and `track-icon-size` are three quarters of `thumb-size`.

The thumb travels the track's width less `thumb-inset` at each end and its own size, and is always
centred on the track's centre line, so any `track-height` and `thumb-size` keep it centred.
`track-border-width` draws an edge inside the fill, in the `-border-color` of each state.

Each token is a `--duc-switch-*` property, which you can also set directly. All styles sit in
`@layer durusu.components`, so unlayered app CSS wins without `!important`.

## With Tailwind

With `@durusu/ui/tailwind` loaded, utilities resolve to Durusu tokens, so utilities and the switch
follow the same theme and mode.

- **Type utilities on the host reach the label**: it inherits the host's font, so
  `class="type-title-small"` restyles it.
- **Prefer inputs to classes.** `labelPosition="before"` swaps the switch and label inside;
  `flex-row-reverse` on the host reaches neither. `disabled` disables; `opacity-*` only looks it.
- **Reach the tokens as arbitrary properties** on the switch or an ancestor:
  `class="[--duc-switch-track-checked-background-color:var(--durusu-sys-success)]"`.

## Files

| File                  | What it holds                                       |
| --------------------- | --------------------------------------------------- |
| `switch.ts`           | `Switch`                                            |
| `switch.html`         | The button, the drawing and the label               |
| `switch-icons.ts`     | `SwitchThumbIcon`, `SwitchTrackIcon`                |
| `switch.scss`         | The styles, in `@layer durusu.components`           |
| `_switch-tokens.scss` | `all-tokens()`, from the design's spec              |
| `_switch-theme.scss`  | `overrides()`, forwarded as `switch-overrides()`    |
| `switch-types.ts`     | Label positions, click actions, icon states, events |
| `switch-config.ts`    | `provideSwitchConfig()`                             |
| `switch-errors.ts`    | Development messages                                |
| `switch-module.ts`    | `SwitchModule`                                      |
