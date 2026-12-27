# Button

`@durusu/ui/button`

Three components that style a native `<button>` or `<a>`: `Button`, with a text label and an icon beside it as needed; `IconButton`, which is icon-only; and `Fab`, the floating action button. None adds an element inside the host: what you write is its content. They share one stylesheet, one set of tokens and one set of state inputs, and each hosts `Pressable` (`@durusu/base/interaction`).

```ts
import { ButtonModule } from '@durusu/ui/button';
// or the standalone components:
import { Button, Fab, IconButton } from '@durusu/ui/button';

@Component({ imports: [ButtonModule], … })
```

```html
<button durusuButton type="submit" [loading]="saving()">Save changes</button>
<button durusuButton="outlined" type="button"><svg aria-hidden="true">…</svg>Export</button>
<button durusuIconButton type="button" aria-label="Settings"><svg aria-hidden="true">…</svg></button>
<button durusuFab type="button" aria-label="Compose"><svg aria-hidden="true">…</svg></button>
<button durusuFab extended type="button"><svg aria-hidden="true">…</svg>Compose</button>
<a durusuButton="tonal" href="/help">Help</a>
```

## API

### `Button`

Selector: `button[durusuButton]`, `a[durusuButton]`. Exported as `durusuButton`.

| Input          | Type                        | Default            |                                                                                         |
| -------------- | --------------------------- | ------------------ | --------------------------------------------------------------------------------------- |
| `durusuButton` | `ButtonAppearanceAttribute` | config, `'filled'` | The emphasis: `filled`, `tonal`, `raised`, `outlined` or `text`. Empty is the config's. |

### `IconButton`

Selector: `button[durusuIconButton]`, `a[durusuIconButton]`. Exported as `durusuIconButton`.

| Input              | Type                        | Default          |                                                       |
| ------------------ | --------------------------- | ---------------- | ----------------------------------------------------- |
| `durusuIconButton` | `ButtonAppearanceAttribute` | config, `'text'` | The emphasis, as the button's. Empty is the config's. |

### `Fab`

Selector: `button[durusuFab]`, `a[durusuFab]`. Exported as `durusuFab`. It has one look, so it takes no appearance.

| Input      | Type      | Default |                                                     |
| ---------- | --------- | ------- | --------------------------------------------------- |
| `extended` | `boolean` | `false` | A label beside the icon, on a pill as wide as both. |

### Inputs all three share

| Input                 | Type               | Default             |                                                                                                                              |
| --------------------- | ------------------ | ------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `color`               | `ColorWithNeutral` | config, `'primary'` | A colour role, or `neutral` for a grey button. See [Neutral](#neutral).                                                      |
| `size`                | `Size`             | config, `'medium'`  | `small`, `medium` or `large`.                                                                                                |
| `disabled`            | `boolean`          | `false`             | Faded, and natively disabled: out of the tab order. On a link, `aria-disabled` and out of the tab order.                     |
| `disabledInteractive` | `boolean`          | config, `false`     | A disabled button stays focusable, marked `aria-disabled` instead, so that its description can say why.                      |
| `loading`             | `boolean`          | `false`             | Busy: a spinner, `aria-busy` and `aria-disabled`, a press does nothing, and focus and colours stay. See [Loading](#loading). |

| Method                     |                                                                        |
| -------------------------- | ---------------------------------------------------------------------- |
| `focus(options?, origin?)` | Focuses the button; with an origin, as if by keyboard, mouse or touch. |

### `ButtonModule`

Imports and exports `Button`, `IconButton` and `Fab`.

### Config

`provideButtonConfig()`, `provideIconButtonConfig()` and `provideFabConfig()` set the defaults in
an injector and the injectors below it; a button's own inputs win.

| Option                | `ButtonConfig` | `IconButtonConfig` | `FabConfig` |
| --------------------- | -------------- | ------------------ | ----------- |
| `appearance`          | `'filled'`     | `'text'`           | none        |
| `color`               | `'primary'`    | `'primary'`        | `'primary'` |
| `size`                | `'medium'`     | `'medium'`         | `'medium'`  |
| `disabledInteractive` | `false`        | `false`            | `false`     |

### `ButtonAppearance`, `ButtonAppearanceAttribute`

The appearances of a button and an icon button, in falling emphasis; the attribute's values add empty.

## Appearances

| Appearance | Look                                                                                                  |
| ---------- | ----------------------------------------------------------------------------------------------------- |
| `filled`   | The colour role's fill. The button's default.                                                         |
| `tonal`    | The role's container fill.                                                                            |
| `raised`   | On the surface with a raised shadow, a step higher on hover and back down when pressed, with no edge. |
| `outlined` | The role's label in an `outline` edge.                                                                |
| `text`     | The label alone. The icon button's default.                                                           |

The FAB is the one floating action of a screen: a disc in the colour role at `elevation-3`, or a pill when `extended`.

## Neutral

`color="neutral"` takes the surfaces rather than a colour role, so it suits actions that should not carry the brand, such as Cancel beside a primary Save, or a dark call to action on a light page. It follows the surface palette in both modes.

| Appearance                   | Look                                                                                      |
| ---------------------------- | ----------------------------------------------------------------------------------------- |
| `filled`                     | `surface-inverse` with `on-surface-inverse`: near black in light mode, near white in dark |
| `tonal`                      | The `surface-strong` wash with `on-surface`                                               |
| `raised`, `outlined`, `text` | An `on-surface` label                                                                     |
| FAB                          | `surface` with `on-surface`                                                               |

The focus ring stays `primary`, as on every button.

```html
<button durusuButton="text" color="neutral">Cancel</button>
<button durusuButton color="neutral">Get started</button>
```

## Content

- **Label.** Write it as text. A label too long for the button's width is cut with an ellipsis. Beside an icon, wrap the label in a `<span>` to cut it.
- **Icon.** Any `<svg>`, `<img>` or `durusu-icon` among the button's children is an icon, 16px, 20px or 24px by the button's size and 8px from the label, on the side you write it: first for leading, last for trailing. Mark it `aria-hidden="true"`. An `<svg>` with no `fill` of its own is filled in the button's content colour, so a filled glyph follows the appearance, the state and the theme; one that sets `fill`, such as `fill="none"` for an outline drawing, keeps it.
- **Icon-only.** Use `durusuIconButton`: square, as tall as a button of its size, with the icon at its own size. Name it with `aria-label`; in development an unnamed one warns, and so does a `durusuButton` that is icon-only.
- **Badge.** Pin a count or a dot to the button with `durusuBadge`. A child marked `aria-hidden="true"` does not count as content.

## Loading

`loading` is the one input for a button at work. From it the button:

- draws a spinner in the icon's place, or over the label when there is none, so the width never changes, and keeps its colours: busy, not broken;
- sets `aria-busy="true"`, and `aria-disabled="true"` so that assistive technology hears it can't be pressed yet;
- keeps its focus: no native `disabled`, so focus is never dropped to the page;
- swallows `click` and `auxclick` before your handlers, so nothing is sent twice.

A child marked `buttonLoadingIndicator` takes the drawn spinner's place, shown only while loading. A `durusu-circular-progress` takes the content colour.

```html
<button durusuButton type="submit" [loading]="saving()">Save</button>

<button durusuButton="tonal" [loading]="sending()">
    <durusu-circular-progress buttonLoadingIndicator size="small" aria-hidden="true" />
    Send
</button>
```

## Effects

A child marked `buttonEffect` is a layer for a visual effect: a shine sweeping across, a light running round the edge, a fill rising from the bottom, a light that follows the pointer. The button only places it, and the look is yours, in your own CSS:

- it covers the button's own box, edge included, with the button's corners;
- it sits over the fill and under the label and icons, so the label stays legible;
- it is clipped to the button, unless you set `overflow: visible` on it, and the pointer never hits it;
- it is dropped while the button is disabled and in forced colours, and whatever it animates stops when motion is turned off app-wide.

Mark it `aria-hidden="true"`: it is decoration, never content, so it is not the button's name, not an icon and not a label to cut. Use a `<span>`, or an `<svg>` for a drawn edge. A button may hold more than one.

```html
<button durusuButton class="shine" type="button">
    <span buttonEffect aria-hidden="true"></span>
    Upgrade now
</button>
```

```scss
@use '@durusu/base' as base;

.shine > [buttonEffect] {
    background: linear-gradient(105deg, transparent 35%, rgb(255 255 255 / 0.35), transparent 65%)
        no-repeat -150% 0 / 60% 100%;
}

.shine:is(:hover, :focus-visible) > [buttonEffect] {
    background-position: 250% 0;
    transition: background-position 700ms ease-out;

    // Reduced motion: no sweep, a soft glow fades in instead.
    @include base.motion-reduced($disabled: false) {
        background: rgb(255 255 255 / 0.12);
        transition: opacity 200ms;
    }
}
```

Play an effect once, as the shine above does: when the pointer arrives or keyboard focus lands, running to an end that looks like the start, so that nothing loops and nothing stays on while the pointer rests. Leaving the button cuts it short. A busy button is the place to play nothing:
`:not(.duc-button--loading)`.

Turn the motion down under `base.motion-reduced()`, as above: a sweep becomes a fade. The button's hover and press tint is mixed into its fill, under the layer, so a layer that covers the fill, such as a gradient, draws its own hover state.

## State

| State                    | Write                          | What happens                                                                                      |
| ------------------------ | ------------------------------ | ------------------------------------------------------------------------------------------------- |
| Disabled                 | `disabled`                     | Faded, natively disabled, out of the tab order.                                                   |
| Disabled, focusable      | `disabled disabledInteractive` | Faded, `aria-disabled`, still focusable, so `aria-describedby` can say why. A press does nothing. |
| Loading                  | `[loading]="saving()"`         | See [Loading](#loading).                                                                          |
| A link that goes nowhere | no `href`                      | Faded. The platform makes it no link.                                                             |
| Menu open                | `aria-expanded="true"`         | Stays tinted, as the trigger that opened the menu sets it.                                        |
| Toggled                  | `aria-pressed="true"`          | Shown in forced colours as selected.                                                              |

The button owns `disabled`, `aria-disabled`, `aria-busy` and `tabindex` on its host. Your own `aria-disabled` and `tabindex`, static or bound with `[aria-disabled]` and `[tabindex]`, are kept; `aria-disabled="false"` on a disabled or loading button warns in development.

```html
<button durusuButton="outlined" disabled disabledInteractive aria-describedby="why">Publish</button>
<p id="why">Add a title to publish.</p>
```

## Ripple

A press ripples from where it lands, and an icon-only button or FAB from its middle, while the app's ripples are on. They are off by default; see [RIPPLE.md](../ripple/RIPPLE.md). A disabled or loading button does not ripple. While they are on, the ripple is the press: the part keeps its hover tint rather than darkening as a whole.

## Sizes

`small`, `medium` and `large` set the height, padding and icon. Every size shares one corner, `radius-lg`, and one type, `label-medium`, so a button's label matches the text of the menu it opens. Medium is 36px tall, padded 16px with a 20px icon 8px from the label; an icon button is square and its icon a step larger.

A side where an icon sits is padded 4px less than a side where the label does, `<size>-icon-padding-inline`. A glyph is drawn inside its box, while letters reach the ends of theirs, so the smaller padding is what leaves both sides of the button looking even. Set it to the value of `<size>-padding-inline` for the same padding on both sides.

<!-- sizes:start: generated by tools/scripts/component-tokens.mjs -->

| Token                            | Small     | Medium    | Large     |
| -------------------------------- | --------- | --------- | --------- |
| `<size>-height`                  | `2rem`    | `2.25rem` | `2.5rem`  |
| `<size>-padding-inline`          | `12px`    | `16px`    | `20px`    |
| `<size>-icon-padding-inline`     | `8px`     | `12px`    | `16px`    |
| `<size>-icon-size`               | `1rem`    | `1.25rem` | `1.5rem`  |
| `<size>-icon-only-size`          | `1.25rem` | `1.5rem`  | `1.75rem` |
| `fab-<size>-size`                | `2.5rem`  | `3.5rem`  | `5rem`    |
| `fab-<size>-icon-size`           | `1.5rem`  | `1.5rem`  | `2rem`    |
| `fab-<size>-padding-inline`      | `12px`    | `16px`    | `24px`    |
| `fab-<size>-icon-padding-inline` | `8px`     | `12px`    | `20px`    |

<!-- sizes:end -->

## Theming

Every look is a token. Set them with `button-overrides()` under any selector:

```scss
@use '@durusu/ui' as durusu;

.brand {
    @include durusu.button-overrides((
        filled-background-color: oklch(52% 0.17 155),
        filled-text-color: white,
        border-radius: var(--durusu-sys-radius-full)
    ));
}
```

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

`<a>` is each appearance and `<s>` each size. A colour role swaps every `primary` colour for the role's; `raised` keeps its surface fill.

The button publishes its corner as `--duc-corner-radius`, `min(radius, height / 2)`, for anything pinned to it.

The stylesheet also works without Angular: `class="duc-button duc-button--outlined duc-button--medium"` on a `<button>`, with the button's CSS loaded; `duc-button--icon` for an icon oynl, `duc-button--fab` for the FAB, and `duc-button--disabled` and `duc-button--loading` for the states, with the ARIA written by you.

## Accessibility

- The host is the native element, so its role, keyboard and form behaviour are the platform's.
- An icon button and a FAB that is not extended need `aria-label`; in development an unnamed button warns.
- Loading and a focusable disabled button are `aria-disabled`, and loading is also `aria-busy`, set from the inputs so that they never disagree with what is drawn.
- The hit area is at least 1.5rem, and 2.75rem on a coarse pointer, whatever the button's own size.
- Focus is a ring outside the edge, for keyboard focus only.
- In forced colours every button has an edge, a disabled one is `GrayText`, a pressed one is `SelectedItem`, focus is `Highlight`, and a loading button keeps its spinner.
- Under `prefers-contrast: more` the outlined edge takes the label's colour.
- The spinner slows under reduced motion and stops when motion is off.
- Printed, a button keeps its colours.
