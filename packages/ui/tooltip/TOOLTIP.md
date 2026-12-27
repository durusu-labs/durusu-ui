# Durusu UI — Tooltip

`[durusuTooltip]` gives its host a short text label, and shows it in a small panel on the inverse surface on hover, keyboard focus or long press. The panel flips when there is no room, and its arrow tracks the trigger.

The design system's rules: one sentence at most, never essential information, never actions or links. Every icon button has one. A disabled control gets none; explain why in visible text.

```html
<button durusuTooltip="Saves your draft">Save</button>

<button durusuTooltip="Delete" class="icon-button">
  <svg aria-hidden="true">…</svg>
</button>

<button [durusuTooltip]="shortcut" tooltipAriaLabel="Copy, Control C">Copy</button>
<ng-template #shortcut>Copy <kbd>Ctrl</kbd> <kbd>C</kbd></ng-template>
```

```ts
import { Tooltip } from '@durusu/ui/tooltip';
// or TooltipModule, which exports it
```

## Inputs

Inputs marked _config_ fall back to `provideTooltipConfig()` when unset.

| Input                   | Type                                    | Default             | Notes                                                                     |
| ----------------------- | --------------------------------------- | ------------------- | ------------------------------------------------------------------------- |
| `durusuTooltip`         | `string \| TemplateRef`                 | required            | Blank text never shows.                                                   |
| `tooltipData`           | `unknown`                               | —                   | Data for template content: `let-x` takes it whole, `let-x="key"` one key. |
| `tooltipAriaLabel`      | `string`                                | —                   | The text assistive technology reads for template content.                 |
| `tooltipPosition`       | `'top' \| 'bottom' \| 'start' \| 'end'` | `'top'`             | Preferred side. `start` and `end` mirror under RTL. Any other value: top. |
| `tooltipTrigger`        | `TooltipTrigger` or an array            | `['hover','focus']` | `hover` (and long press), `focus`, `click` (toggles), `manual`.           |
| `tooltipOpenDelay`      | `number`                                | _config_ (500)      | ms, on hover. Keyboard focus shows at once.                               |
| `tooltipCloseDelay`     | `number`                                | _config_ (0)        | ms. A hoverable tooltip waits at least 80ms.                              |
| `tooltipHoverable`      | `boolean`                               | _config_ (`true`)   | Stays shown while the pointer is over it.                                 |
| `tooltipShowArrow`      | `boolean`                               | _config_ (`true`)   | Draws an arrow at the trigger.                                            |
| `tooltipTouchGestures`  | `boolean`                               | _config_ (`true`)   | A long press shows it.                                                    |
| `tooltipPanelClass`     | `string \| string[]`                    | —                   | Added after the config's `panelClass` on the overlay pane.                |
| `tooltipPositionTarget` | element or selector                     | —                   | Place against this instead of the host.                                   |
| `tooltipDisabled`       | `boolean`                               | `false`             | Hides it, and withdraws its text from the host.                           |

Every input applies while the tooltip is shown.

Outputs: `tooltipOpened` (as the tooltip starts to show) and `tooltipClosed` (once it has hidden). A tooltip hidden before it showed emits neither.

Methods, through `exportAs: 'durusuTooltip'`: `show(delay?)`, `hide(delay?)`, `toggle()`, `isVisible()`.

## Behavior

- **Hover** shows after the show delay, from a mouse, on a touch laptop too. The mouse events a touch emulates are ignored, so touch never strands a tooltip.
- **Warm-up**: once one tooltip has shown, the next shows without its delay, so the pointer can run along a toolbar. The page stays warm for `skipDelayWindow` (300ms) after a tooltip hides.
- **One at a time**: showing a tooltip hides the one shown before it.
- **Focus** shows at once, for keyboard focus only. Blur hides.
- **Long press** (`touchLongPressDelay`, 500ms) shows at the touch point, and suppresses the context menu it would raise on Android. Release hides, however long the press was held. A finger that scrolls, or a second finger that makes it a pinch, shows nothing.
- **Hoverable** (the default): the tooltip stays shown while the pointer is over it, so its text can be read at any zoom. A bridge spans the gap on the trigger's side, and the pointer gets 80ms to cross. The rest of the panel lets clicks through.
- **Escape** anywhere hides a shown tooltip, without moving the pointer or focus. It is claimed first, in the capture phase, so a surrounding dialog stays open. Modified or already-handled presses are left alone.
- **Wheel** or **press** anywhere but the trigger or the tooltip hides it. These listeners only run while it is shown.
- **Placement** tries the preferred side, then the side across the trigger. Near a viewport edge the tooltip is pushed along into view rather than moved beside the trigger, where it would cover its neighbours.
- **Scroll** moves the tooltip with its trigger, and closes it once the trigger leaves the view.
- **Removal**: a trigger taken off the page hides its tooltip, as when the popover or menu holding it closes. One taken off while it waits out the show delay never shows.
- **Disabling**: a trigger that becomes `disabled` or `aria-disabled="true"` while its tooltip shows hides it at once, as a button that disables itself on click does. A disabled button may never report the pointer leaving.
- An invalid `tooltipPositionTarget` selector anchors to the host, as one that matches nothing does.
- Re-entering the trigger while the tooltip fades out brings it straight back. The fading tooltip lets the pointer through.

## Accessibility

The text, or `tooltipAriaLabel` for template content, goes to the trigger:

- as its `aria-label` when the trigger has no name of its own, as an icon button does. Text inside `aria-hidden` elements, such as the icon, does not count as a name.
- as its `aria-describedby` description otherwise.

A name of its own is text, `aria-label`, `aria-labelledby`, an `alt`, a `<label>` around or `for` an `<input>`, `<select>` or `<textarea>`, or the value of an `<input type="button">`. Submit and reset inputs always have one. A placeholder is not a name. The check runs after the trigger renders, and again when it takes focus or its tooltip shows, so text that arrives late takes the name back. An `aria-label` the page writes over the tooltip's is left in place.

Either way it is read without the tooltip showing, and is withdrawn while disabled and on destroy. The tooltip itself has `role="tooltip"` and is `aria-hidden`, so nothing is read twice. It never takes focus. A natively disabled or `aria-disabled="true"` host never shows a tooltip, unless it is also `aria-busy="true"`: a loading button is unavailable only while it works.

## Configuration

```ts
providers: [provideTooltipConfig({ openDelay: 300, showArrow: false })];
```

Nested providers merge over the ones above them. Fields: `openDelay` (500), `closeDelay` (0), `skipDelayWindow` (300), `touchLongPressDelay` (500), `viewportMargin` (8), `hoverable` (`true`), `showArrow` (`true`), `touchGestures` (`true`), `panelClass`. An invalid number falls back to its default, with a warning in development.

## Theming

The tooltip carries `duc-tooltip--top`, `--bottom`, `--start` or `--end` for the side it landed on, which can differ from the one asked for near a viewport edge. Like `tooltipPosition`, the names are logical. It also carries `--open` from the start of its entry, `--leaving` while it fades out, `--hoverable` and `--arrow`.

The tooltip renders in a body-level overlay, outside any component's scope. Theme it at `:root`, or scope it through `tooltipPanelClass` or the config's `panelClass`:

```css
.dense-tips .duc-tooltip {
  --duc-tooltip-max-width: 12rem;
}
```

or through `tooltip-overrides()` from `@durusu/ui`, which fails the build on an unknown name. It writes onto the selector it is in, since the tooltip is not inside it:

```scss
@use '@durusu/ui' as durusu;

:root {
  @include durusu.tooltip-overrides((max-width: 20rem, offset: 4px));
}
```

The library's `@durusu/ui` entry forwards it as `@forward 'tooltip/tooltip-theme' as tooltip-*;`.

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

The tooltip slides in as it fades in: it starts `enter-distance` back toward its trigger and moves into place, so one above its trigger rises, one below drops, and one at the `start` or `end` moves outward, mirrored under RTL. It leaves with a fade, holding its place. Both follow the side it landed on, and the arrow moves with the surface.

There is no zoom. A scaled panel is drawn resampled: hairlines such as a `<kbd>` border and small glyphs blur while it moves, then snap back to sharp when it stops, which reads as a flicker. A translation ends on whole pixels, so the text lands sharp.

Durations ride the motion system. Reduced motion keeps only the fade, shortened, and drops the slide, by `prefers-reduced-motion` or the `data-durusu-motion` mark. Disabled motion zeroes both.
