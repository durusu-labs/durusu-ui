# Durusu UI — Toggle button

A button that stays pressed. `durusuToggleButton` goes on a native `<button>`, so the element keeps its keyboard, focus and name. On its own it turns one setting on or off. In a `<durusu-toggle-group>` it is one segment of an outlined control that picks one of two to five options, or several.

```html
<button durusuToggleButton [(checked)]="pinned">Pin to top</button>

<durusu-toggle-group aria-label="Calendar view" [(value)]="view">
    <button durusuToggleButton value="day">Day</button>
    <button durusuToggleButton value="week">Week</button>
    <button durusuToggleButton value="month">Month</button>
</durusu-toggle-group>

<durusu-toggle-group multiple aria-label="Repeat on" [(value)]="days">
    <button durusuToggleButton value="mon">Mon</button>
    <button durusuToggleButton value="tue">Tue</button>
</durusu-toggle-group>
```

```ts
import { ToggleButton, ToggleGroup } from '@durusu/ui/toggle-button';

readonly view = signal<'day' | 'week' | 'month'>('week');
readonly days = signal<string[]>([]);
```

Import the standalone classes you use, or `ToggleButtonModule`, which brings both.

## When to use

| For                                                      | Use                                        |
| -------------------------------------------------------- | ------------------------------------------ |
| One of two to five short options, shown side by side     | a group                                    |
| Any number of two to five options, shown side by side    | a group with `multiple`                    |
| One setting that is on or off, shown as a button         | a standalone toggle                        |
| A setting that is on or off and applies at once          | a switch                                   |
| More than five options, or options with descriptions     | a select, or radio buttons                 |
| Moving between views of content, each with its own panel | tabs                                       |
| An action                                                | a button: it is never pressed and released |

A toggle's name says what it does and stays the same pressed or not: "Mute", not "Mute" then "Unmute". The state is `aria-pressed`, and an icon may change with it.

## Standalone

A toggle outside a group is marked `aria-pressed`. `[(checked)]` holds its state; a click, Space or Enter flips it. It draws its own `outline` edge, and when pressed its edge takes the selected edge colour, `primary` at 50%.

## In a group

A group reads as one outlined control with the outer corners. Every segment is the group's full height and draws its own stretch of the 1px `outline` edge and the one divider before it; only the last draws the outer end, so no two translucent lines ever overlap into a darker one. The first and last round the group's corners. A selected segment draws its stretch of the edge in the selected edge colour, and the divider after it takes that colour too.

A group selects one toggle by default. Its `value` is that toggle's `value`, and the toggles are radios of a radio group: `role="radiogroup"` on the group, `role="radio"` and `aria-checked` on each toggle. Pressing the selected toggle changes nothing.

With `allowEmpty`, pressing the selected toggle clears the value to `null`. A radio cannot be unchecked, so the group is then `role="group"` and each toggle is marked `aria-pressed`, and the arrow keys move focus without selecting.

With `multiple`, any number are selected. The group is `role="group"`, each toggle is marked `aria-pressed`, and the value is an array of the selected toggles' values in their order on the page, whatever order they were pressed in. A press rebuilds the array from the toggles, so a value that no toggle has is dropped at the next press, and toggles that share a value are pressed together. Set `multiple` once: the value changes shape with it.

The group's value is the only source of selection: a toggle is selected when its value is the group's, or in the group's array, and a toggle added later whose value matches is selected as it arrives. `checked` does nothing on a grouped toggle. The group's `size` applies to every segment; a segment's own is for standalone toggles.

In a place too narrow for the row, joined toggles shrink and cut their labels short, so keep the labels brief or use `separated`, whose toggles wrap.

With `separated`, the toggles stand apart: each keeps its own border and corners, with the `separated-gap` token between them. Only the look changes. They are still one control with one value, one name and one tab stop.

Name the group, as you would a fieldset: `aria-label`, or `aria-labelledby` pointing at a visible label. Use two to five toggles; past five, use a select.

`ToggleGroup` is generic: `[(value)]` takes the signal's own type, such as `signal<'day' | 'week'>`, and so does `(selectionChange)`. Keep the toggles' values to that type; an unbound value starts `null`.

## API

### `button[durusuToggleButton]`

| Input                  | Type      | Default                  | Notes                                                                     |
| ---------------------- | --------- | ------------------------ | ------------------------------------------------------------------------- |
| `value`                | `unknown` | —                        | In a group: the value the group takes, or adds. Compared with `===`.      |
| `checked`              | `boolean` | `false`                  | Two-way. Standalone only.                                                 |
| `size`                 | `Size`    | config → `medium`        | Standalone only; in a group, the group's.                                 |
| `disabled`             | `boolean` | `false`                  | A disabled group disables it too.                                         |
| `disabledInteractive`  | `boolean` | group → config → `false` | Disabled but focusable; see [Disabled](#disabled).                        |
| `aria-disabled`        | `boolean` | —                        | Your own value, kept over the toggle's.                                   |
| `tabIndex`, `tabindex` | `number`  | —                        | Static or bound, either spelling. In a group, only its tab stop takes it. |

`focus(options?, origin?)` focuses it; with an `origin`, as if by keyboard, mouse or touch. The host gets `type="button"`, so it never submits a form. `group` is the group it belongs to, or `null`.

### `<durusu-toggle-group>`

| Input / output          | Type                         | Default           | Notes                                                                           |
| ----------------------- | ---------------------------- | ----------------- | ------------------------------------------------------------------------------- |
| `value`                 | `T`                          | `null`            | Two-way. Also a form control: `formControlName`, `[formControl]`, `ngModel`.    |
| `multiple`              | `boolean`                    | `false`           | Any number selected; the value is an array.                                     |
| `allowEmpty`            | `boolean`                    | `false`           | In a single-selection group, pressing the selected toggle clears the value.     |
| `separated`             | `boolean`                    | `false`           | The toggles stand apart, each with its own border and corners.                  |
| `orientation`           | `'horizontal' \| 'vertical'` | `horizontal`      | `vertical` stacks the segments, as wide as the widest.                          |
| `size`                  | `Size`                       | config → `medium` | The group's and every segment's.                                                |
| `showCheckmark`         | `boolean`                    | config → `false`  | Selected toggles show a checkmark.                                              |
| `disabled`              | `boolean`                    | `false`           | Disables every toggle. A disabled form control does too.                        |
| `required`              | `boolean`                    | `false`           | A toggle must be selected. A `required` validator or rule sets it too.          |
| `showErrors`            | `ShowErrors`                 | forms config      | When an invalid group shows its errors.                                         |
| `errorState`            | `boolean`                    | —                 | Shows the invalid state, or hides it, whatever the form says.                   |
| `aria-labelledby`       | `string`                     | —                 | What names the group; a field's label follows it.                               |
| `aria-describedby`      | `string`                     | —                 | What describes the group; a field's hints or errors follow it.                  |
| `disabledInteractive`   | `boolean`                    | config            | Every toggle's; a toggle's own wins.                                            |
| `selectionFollowsFocus` | `boolean`                    | config → `true`   | In a single-selection group without `allowEmpty`, the arrow keys select.        |
| `(selectionChange)`     | `ToggleButtonChange<T>`      |                   | The user pressed a toggle and the value changed. Never for a value set in code. |

`ToggleButtonChange` is `{ source, checked, value }`: the toggle pressed, whether it is now selected, and the group's value now. `errorState` read back from the group is a signal of whether it shows as invalid.

## Sizes

Medium is 36px tall, small 32px and large 40px, with 16px, 20px and 24px icons 8px from the label.

<!-- sizes:start: generated by tools/scripts/component-tokens.mjs -->

| Token                   | Small  | Medium    | Large    |
| ----------------------- | ------ | --------- | -------- |
| `<size>-height`         | `2rem` | `2.25rem` | `2.5rem` |
| `<size>-padding-inline` | `12px` | `16px`    | `20px`   |
| `<size>-icon-size`      | `1rem` | `1.25rem` | `1.5rem` |

<!-- sizes:end -->

The sizes are the button's, so a group stands level with buttons in a toolbar; the group's edge counts towards its height.

## Icons

Project an `<svg>` (or `<img>`) beside the label or alone. It is 16px, 20px or 24px by the toggle's size, 8px from the label, and draws in the toggle's colour when it uses `currentColor`. An icon alone needs `aria-label` on the toggle.

```html
<button durusuToggleButton value="start" aria-label="Align start">
    <svg viewBox="0 0 24 24" aria-hidden="true">…</svg>
</button>
```

## Checkmark

`showCheckmark` on a group grows a check into each selected toggle, beside its label: a second cue beside the fill, for those who cannot tell the colours apart. It is off by default. An unselected toggle's label stays centred.

## Radius

Every size shares one corner, `radius-lg`, in the `border-radius` token. Change it with `toggle-button-overrides()` on a scope: `radius-full` for a pill, `0` for a square picker. Segments round only the group's outer corners, less its edge, so their fills and focus rings follow its curve.

```scss
@use '@durusu/ui' as durusu;

.size-picker {
    @include durusu.toggle-button-overrides((border-radius: 0));
}
```

A group is `inline-flex`. To span its container with equal segments, style it:

```css
durusu-toggle-group.full {
    display: flex;
}

durusu-toggle-group.full > [durusuToggleButton] {
    flex: 1;
}
```

## States

- **Selected** takes the chosen-row tint, `primary` at `opacity-hover`, with `primary` content (moved 20% toward ink in light mode, so it reads on the tint), and a `primary` 50% edge.
- **Hover and press** lay a state layer in the content's own colour at `opacity-hover` and `opacity-press`. With the app's ripples on (`provideRippleConfig({ enabled: true })`), the press is a ripple instead, over the hover tint.
- **Focus** is a 2px `primary` ring: 2px outside a standalone toggle. In a group it is drawn inside the group's edge, so that its neighbours never cover it.
- **Disabled** takes the colour out: content `on-surface` at `opacity-disabled-content`, edge and selected fill `on-surface` at `opacity-disabled-container`, no state layer.
- **Invalid** turns the group's edge 2px `danger`, without moving its segments.

## Disabled

A disabled toggle is natively `disabled`: out of the tab order, and passed by on the arrow keys.

`disabledInteractive` keeps it focusable and hoverable, marked `aria-disabled`; a press changes nothing and your own `(click)` does not run. The arrow keys reach it but do not select it. Use it when the toggle must still say why it is unavailable, such as a sold-out size, with `aria-describedby` pointing at the reason.

## Forms

A group is a control value accessor. A disabled control disables it, a reset clears it, and it is touched when focus leaves the group, not as it moves between toggles. `Validators.required` fails `null` and an empty array alike.

```ts
readonly form = new FormGroup({
    delivery: new FormControl<string | null>(null, Validators.required),
    extras: new FormControl<string[]>([], { nonNullable: true })
});
```

## Keyboard

| Key          | Single-selection group                                     | Group with `multiple` or `allowEmpty`                        |
| ------------ | ---------------------------------------------------------- | ------------------------------------------------------------ |
| Tab          | to the selected toggle, else the first that can take focus | to the toggle focus last reached, else as a single selection |
| Arrow keys   | focus the next or previous toggle and select it, wrapping  | focus the next or previous toggle, wrapping                  |
| Home, End    | the first, the last                                        | focus the first, the last                                    |
| Space, Enter | the button's own: press the focused toggle                 | press the focused toggle                                     |

A group is one tab stop in every mode. A standalone toggle is a button: Tab reaches it, and Space or Enter presses it.

Left and right follow the direction drawn: on a right-to-left page, the left arrow goes to the next toggle. A key with a modifier is left to the page.

Where selecting costs something, such as a request, set `[selectionFollowsFocus]="false"`: the arrow keys then only move focus, and Space or Enter selects.

## Development warnings

In development the toggle and the group warn of: a group with no name; a group with fewer than two or more than five toggles; a toggle with no name, such as an icon without `aria-label`; `checked` on a grouped toggle; and a toggle with no `value` pressed in a group.

## Configuration

```ts
providers: [provideToggleButtonConfig({ size: 'small', showCheckmark: true })];
```

| Setting                 | Default  |
| ----------------------- | -------- |
| `size`                  | `medium` |
| `showCheckmark`         | `false`  |
| `disabledInteractive`   | `false`  |
| `selectionFollowsFocus` | `true`   |

A provider merges over its ancestors'. The inputs of a group, then a toggle, win over the config.

## Theming

```scss
@use '@durusu/ui' as durusu;

.brand-toggles {
    @include durusu.toggle-button-overrides(
        (
            border-radius: durusu.token(radius-full),
            selected-background-color: durusu.token(tertiary-container),
            selected-text-color: durusu.token(on-tertiary-container),
            selected-segment-focus-ring-color: durusu.token(on-tertiary-container),
        )
    );
}
```

The mixin writes onto the rule it is in, so the tokens reach the groups and toggles under it. A name it does not know fails the build, listing the names it does. There are no colour variants: selected is always primary.

- Shape: `border-radius` (`radius-lg`, every size), `border-width` and `divider-width` (1px)
- Per size (`small-`, `medium-`, `large-`): `<s>-height`, `<s>-padding-inline`
- Colour: `background-color` (`surface`), `text-color` (`on-surface`), `border-color` and `divider-color` (`outline`), `selected-background-color` (`primary` at `opacity-hover`), `selected-text-color` (`primary`, darkened in light mode), `selected-border-color` (`primary` at 50%), `invalid-border-color` (`danger`)
- Disabled: `disabled-text-color`, `disabled-border-color`, `selected-disabled-background-color`
- State: the state layer takes the content's colour, at the system's `opacity-hover` and `opacity-press`
- Focus ring: the shared [focus ring](../theming/THEMING.md#shared-parts) tokens; a segment's ring is inset by `segment-focus-ring-offset` (-2px), in `selected-segment-focus-ring-color` (`primary`) on a selected segment
- Invalid: `invalid-border-width` (2px)
- Icons: `<s>-icon-size` (16px, 20px, 24px), `gap` (8px)
- Motion: `transition-duration` (150ms), `transition-easing` (`easing-move`); the checkmark grows on the same
- Type: `font`, one CSS `font` value of the weight, the type role and the family, the same at every size. The letter spacing follows the type role.
- Hit area: `touch-target-size` (1.5rem), `coarse-touch-target-size` (2.75rem)

The styles are in `@layer durusu.components`, so your own unlayered rules win without `!important`.

## In a field

Put the group in a [`<durusu-field>`](../field/FIELD.md) to give it a visible label, hints and errors. It connects to the field by itself: the group is named by the field's label, after its own `aria-labelledby`, described by its hints or errors, and a click on the label focuses the selected toggle. Its own `aria-labelledby` and `aria-describedby` come first.

```html
<durusu-field>
    <label fieldLabel>Alignment</label>
    <durusu-toggle-group formControlName="align">…</durusu-toggle-group>
</durusu-field>
```

## Accessibility

- Roles and states follow the context: `radiogroup` and `radio` with `aria-checked` for one of several; `group` and `aria-pressed` for any of several, for one that can be cleared, and standalone.
- The checkmark and the hit area are hidden from assistive technology; the state attributes carry the selection.
- The focus ring shows on a disabled-interactive toggle too.
- Every toggle has a 1.5rem hit area, 2.75rem on a coarse pointer, by extending the hit area, not the visual. In a group it grows only off the line of segments, so it never covers the next one.
- Forced colours show the selection in the system's `SelectedItem` colours, and a disabled toggle in `GrayText`.
- Printed, the selected fill prints.
- Motion follows the theme's duration tokens, so reduced motion applies.

## Patterns

- **A view switch:** list and grid, small, with icons beside the labels.
- **A billing period:** monthly and yearly, large, centred above the plans.
- **A chart range:** 1D to 1Y, small.
- **Text formatting:** a `multiple` group of icon-only toggles, each with `aria-label`.
- **Call controls:** standalone, icon-only toggles with fixed names; the icon changes, `aria-pressed` says the state.
- **A size picker:** square corners from overrides, sold-out sizes `disabledInteractive` with `aria-describedby` to the reason, and a required check on submit.
- **A settings choice:** a vertical group beside a line that explains the current choice, joined by `aria-describedby`.
