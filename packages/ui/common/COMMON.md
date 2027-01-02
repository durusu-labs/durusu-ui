# Common

`@durusu/ui/common` holds what the Durusu components share and no single component owns: the scales their inputs speak, the helper that writes their class names, and the Sass for sizes, corners, pop-up panels, scrollbars and the focus ring. Behaviour that is not about the look, such as focus, overlays, motion, dates and forms, lives in `@durusu/base`. Common imports `@durusu/base` and `@durusu/theming`, and no component.

```ts
import { classMap, Color, Size, sizeAttribute } from '@durusu/ui/common';
```

## Scales

A scale is the set of words an input accepts. Every component that has a size, a colour or an orientation types it with the same scale, so the words mean the same thing everywhere.

| Type               | Words                                                                      |
| ------------------ | -------------------------------------------------------------------------- |
| `Size`             | `small`, `medium`, `large`                                                 |
| `Color`            | `primary`, `secondary`, `tertiary`, `success`, `warning`, `danger`, `info` |
| `ColorWithNeutral` | Every `Color`, and `neutral`, which takes the surface tokens               |
| `Orientation`      | `horizontal`, `vertical`                                                   |
| `Radius`           | `none`, `xs`, `sm`, `md`, `lg`, `xl`, `2xl`, `3xl`, `4xl`, `full`          |
| `IconPosition`     | `start`, `end`                                                             |

Each `Color` names a pair of system tokens, `--durusu-sys-<color>` and `--durusu-sys-on-<color>`, and each `Radius` but `none` names `--durusu-sys-radius-<radius>`.

## Input transforms

`sizeAttribute`, `colorAttribute`, `colorWithNeutralAttribute` and `orientationAttribute` are input transforms. Each keeps a word of its scale, trimmed, and gives `undefined` for anything else, so a component falls back to its default. An unset or blank value is dropped silently; a wrong word is dropped with a warning in development.

```ts
readonly size = input(undefined, { transform: sizeAttribute });
readonly color = input(undefined, { transform: colorWithNeutralAttribute });
```

## Class names

`classMap()` gets the classes of a block, or of an element of a block, with the modifiers that are on. The result binds to `[class]`.

```ts
classMap({
    block: 'duc-button',
    modifiers: ['small', ['loading', this.loading()], this.color()]
});
// { 'duc-button': true, 'duc-button--small': true, 'duc-button--loading': true, … }

classMap({ block: 'duc-button', element: 'label' });
// { 'duc-button__label': true }
```

A modifier is a name, which is on, or a `[name, on]` pair. A falsy modifier is skipped, so an unset input can be passed as it is.

## Styles

The Sass in `common/styles` is used by relative path from inside the package. The mixins that go with a base primitive, for motion, disclosure and overlay arrows, are in `@use '@durusu/base' as base`.

| File                    | Holds                                                                             |
| ----------------------- | --------------------------------------------------------------------------------- |
| `_sizes.scss`           | The heights, the three control steps, the gap, the hit areas and `touch-target()` |
| `_shape.scss`           | `inner-radius()`, `field-inner-radius()` and `capped-radius()`                    |
| `_color.scss`           | `primary-text-color()`, `primary` as text, at 4.5:1 on the page and on its tints  |
| `_icon.scss`            | `stroked`, an icon's lines: 2px on a 24px grid with round ends                    |
| `_layers.scss`          | `$raised` and `$above-raised`, the only `z-index` levels a host may take          |
| `_overlay-panel.scss`   | The pop-up panel: its surface, rows, status line and `option-panel()`             |
| `_vendor-prefixes.scss` | `prefix()`, `interactive-reset()`, `scrollbar-style()` and `font-smoothing()`     |
| `_state-layer.scss`     | `fill()`, a fill with the hover and press tint over it                            |
| `_fill-container.scss`  | `fill-container()`                                                                |

### Scrollbars

The thumb stands `inset` (4px) from the edge of whatever scrolls. A list of rows ends as far from the thumb on the other side: the list gives `scrollbar-style()` its own padding as `$content-padding`, which is then part of that space. Text, as in a dialog or a textarea, keeps its own margin, and the thumb stands in it. Firefox places its scrollbar itself.

### Sizes

A control is 2rem, 2.25rem or 2.5rem tall. `sizes.control($size, $key)` returns one value of a step: its `height`, its `padding-inline`, the `icon` beside a label or the `icon-only`. A size moves the box, the padding and the icon together, and never the type or the corner.

```scss
@use '../common/styles/sizes';

.duc-example--small {
    height: sizes.control(small, height);
    padding-inline: sizes.control(small, padding-inline);
}

.duc-example__close {
    position: relative;
    @include sizes.touch-target();
}
```

`touch-target()` grows the hit area to 2.75rem on a touch screen without growing what is drawn. `touch-height()` grows the row or tab itself, for what stands against its neighbours, where a finger is the main pointer.

### Corners

A component has one corner at every size, chosen by its role: a mark takes `radius-sm`, a part `radius-md`, a control and a pop-up panel `radius-lg`, a surface `radius-xl` and a pill `radius-full`. Anything inset in a rounded frame takes `shape.inner-radius($radius, $inset)`, which keeps the two corners concentric, and never under `radius-sm`. The rows of a panel, the items of a menubar and a chosen segment are never under `radius-md`.

### Stacking

A component whose own pieces stack with `z-index` isolates itself, so those numbers stay inside it. Panels that float over the page open in the browser's top layer and take no number. The two levels in `_layers.scss` are for what sits in the page's own flow, such as a sticky toolbar.

### Pop-up panels

`_overlay-panel.scss` draws the panel every menu and option list opens: `surface()` for its corner, hairline and ground, `inset()` and `list()` for its rows' column, `row()` and `row-tint()` for one row, and `status()` for the loading or empty line. `option-panel()` builds the whole panel of a select-like component from its token slots, which `option-panel-slots()` collects.

## Shared tokens

Three token sets describe what many components draw alike. A component reads one with `token($name)`, which gives the shared custom property over its default.

| File                      | Tokens                                                                            |
| ------------------------- | --------------------------------------------------------------------------------- |
| `_panel-tokens.scss`      | `border-radius`, `elevation-shadow`, `offset`, `background-color`, `border-color` |
| `_focus-ring-tokens.scss` | `width`, `offset`, `color`                                                        |
| `_scrollbar-tokens.scss`  | `thumb-size`, `inset`, `thumb-color`, `hover-thumb-color`, `active-thumb-color`   |

An app changes them from the package's Sass entry, for everything under the selector the mixin is in:

```scss
@use '@durusu/ui' as ui;

html {
    @include ui.panel-overrides((border-radius: 8px));
    @include ui.focus-ring-overrides((width: 3px, offset: 1px));
    @include ui.scrollbar-overrides((thumb-size: 8px));
}
```

A name that is not a token of the set fails the build. A component's own `panel-*` or `focus-ring-*` token still wins for that component.
