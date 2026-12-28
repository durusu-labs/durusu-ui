# Durusu UI — Progress bar

`@durusu/ui/progress-bar`: a bar that shows how far a task has got, or that it is running.

```ts
import { ProgressBar } from '@durusu/ui/progress-bar';
// or, for an NgModule
import { ProgressBarModule } from '@durusu/ui/progress-bar';
```

Given a `value`, the bar is determinate: its fill grows from the start of the track. Given none, it is indeterminate: a segment travels the track on a loop. Name it with a `label`, which also shows above the track, or with `aria-label`.

```html
<durusu-progress-bar label="Uploading report" showValue [value]="uploaded()" />

<durusu-progress-bar aria-label="Loading results" />

<durusu-progress-bar
    label="Product tour"
    [value]="played()"
    [bufferValue]="loaded()"
/>
```

Use it for waits over about a second; for shorter ones, show nothing. For a wait of unknown length in place, such as inside a button or a card, use the circular progress. Use determinate whenever the total is known.

## `<durusu-progress-bar>`

`exportAs: 'durusuProgressBar'`

| Input             | Type                               | Default           | Notes                                                                                          |
| ----------------- | ---------------------------------- | ----------------- | ---------------------------------------------------------------------------------------------- |
| `value`           | `number`                           | —                 | From 0 to 100, clamped. Set, the bar is determinate; unset or unreadable, indeterminate.       |
| `bufferValue`     | `number`                           | —                 | From 0 to 100, clamped. A second fill beneath the value. Determinate only.                     |
| `mode`            | `'determinate' \| 'indeterminate'` | from `value`      | Set `'indeterminate'` to travel while a value is held.                                         |
| `color`           | a colour role                      | config: `primary` | Recolours the fill alone. `success` once done, `danger` once failed.                           |
| `label`           | `string`                           | —                 | Shown above the track at its start. It names the bar.                                          |
| `valueText`       | `string`                           | —                 | Shown above the track at its end, and spoken in place of the percentage, in either mode.       |
| `showValue`       | `boolean`                          | `false`           | Shows a determinate bar's value at the end of the row: the config's text, else the percentage. |
| `disabled`        | `boolean`                          | `false`           | Greys the bar and stops its motion.                                                            |
| `aria-label`      | `string`                           | —                 | The name, where there is no `label`; it wins over one.                                         |
| `aria-labelledby` | `string`                           | the label's ID    | The ID of the element that names the bar.                                                      |

| Output         | Payload                   | Notes                                                                                |
| -------------- | ------------------------- | ------------------------------------------------------------------------------------ |
| `animationEnd` | `ProgressBarAnimationEnd` | `{ value }`: the determinate fill has settled on a new value. See [Motion](#motion). |

An unknown `color` is dropped, with a development warning. An unknown `mode` is dropped, and the
value decides.

### Anatomy

- **Track**: the full length, `surface-strong`, with `radius-full` ends.
- **Fill**: the completed part, `primary`, with `radius-xs` ends. It slides in from the start edge, so its ends stay round at any value.
- **Buffer**: an optional second fill in `outline-subtle`, beneath the fill, for content that loads ahead of where it plays, such as a video. It is not announced.
- **Label and value**: an optional row above the track, 8px from it. The label is `label-medium` in `on-surface`; the value `body-small` in `on-surface-muted`, at the end.

The bar spans its container. Its track is 4px high and has no size or thickness input the `height` token changes it for a theme or a region.

### Gradients

Three tokens each lay an image, such as a gradient, over a part's colour. All are `none` by default.

| Token           | Paints                                                                                        |
| --------------- | --------------------------------------------------------------------------------------------- |
| `track-image`   | The track.                                                                                    |
| `fill-image`    | The fill. The image spans the whole track and stays put, so the fill uncovers it as it grows. |
| `segment-image` | The indeterminate segment. The image spans the segment and travels with it.                   |

```scss
.health {
    @include durusu.progress-bar-overrides(
        (
            fill-image: linear-gradient(to right, #22c55e, #eab308, #ef4444),
            segment-image: linear-gradient(to right, transparent, currentColor, transparent)
        )
    );
}
```

A `fill-image` that runs green to red shows only green at 20% and reaches red at 100%. For a gradient that is whole at every value, such as a brand gradient on the segment, use `segment-image`. An image with transparent parts shows the part's colour through them: set `fill-color: transparent` to show the track instead.

Write a gradient for left to right. Right to left the track mirrors, and the image with it. A disabled bar drops every image, which would hide its grey, and so do forced colours.

### Custom track

```html
<durusu-progress-bar label="Profile complete" [value]="60">
    <ng-template progressBarTrack let-bar>
        @for (from of [0, 25, 50, 75]; track from) {
            <span class="segment" [class.on]="bar.fill > from"></span>
        }
    </ng-template>
</durusu-progress-bar>
```

`<ng-template progressBarTrack>` draws the whole track, in place of the track and its fill. As `$implicit` it is given:

| Field           | Is                                                                    |
| --------------- | --------------------------------------------------------------------- |
| `fill`          | The filled share, from 0 to 100.                                      |
| `buffer`        | The loaded share, from 0 to 100, if there is one.                     |
| `indeterminate` | Whether progress is unknown, which the template draws in its own way. |
| `disabled`      | Whether the bar is disabled.                                          |

`--duc-progress-bar-fill` holds the same share as a percentage, and moves to a new value as the built-in fill does. Use it for lengths, places and gradient stops, and `fill` for parts that turn on one by one.

The template's box takes the fill's colour, so a drawing in `currentColor` follows the component's states and forced colours. A drawing in colours of its own handles them itself. The drawing is hidden from assistive technology, which reads the component. It is as tall as what it holds, and no shorter than `height`. `animationEnd` follows the property.

For a gradient alone, the image tokens above are simpler: they keep the cut, the states and right to left.

### Status

When a task completes, switch to the success fill with a "Done" value; when it fails, to danger with the reason. A warning fill is allowed. Say the status in the value text too: the colour only repeats it.

```html
<durusu-progress-bar
    label="Uploading photos"
    [value]="progress()"
    [color]="failed() ? 'danger' : done() ? 'success' : 'primary'"
    [valueText]="failed() ? 'Network lost. Try again.' : done() ? 'Done' : undefined"
/>
```

## Motion

- **Determinate**: the fill and the buffer move to each new value in 250ms on `easing-move`, as the circular progress's arc does. `animationEnd` fires when the fill lands, once for the value it lands on: a value that changes on the way is reported when the last move ends.
- **Indeterminate**: a 40% segment travels the track, from before its start to past its end, in `indeterminate-duration` (`1600ms`, 800ms twice) on a gentle ease-in-out, `cubic-bezier(0.4, 0, 0.6, 1)`, so it never parks at either end. It moves by transform alone, so nothing repaints per frame. At rest, it sits in the middle of the track, where it cannot be read as a value.
- **Between them**: the fill keeps its place, hidden, while the segment travels, so it returns to its value without moving, and `animationEnd` fires. A value that changes as it returns still moves.

The page's motion state, `data-durusu-motion` on the root:

- `reduced`: the segment pulses in opacity in the middle of the track instead of travelling, down to `pulse-opacity` and back over `indeterminate-duration`. The determinate fill follows the system's shortened durations.
- `disabled` (`provideMotionConfig({ animationsDisabled: true })`, or `NoopAnimations`): nothing moves. The segment rests in the middle, and `animationEnd` still fires for each value.
- unset: `prefers-reduced-motion: reduce` counts as `reduced`.

`animationEnd` does not depend on a transition running. With animations off, a `fill-duration` of `0s`, or a bar that is not rendered (`display: none`), no transition runs, and the value is reported two frames after it is set.

## Direction

The bar reads the page's direction with `:dir()`, from `dir` on it or any ancestor. Right to left, its track mirrors as a whole: the fill, the buffer and the segment start from the right, and the label and value swap ends. The mirror sits on the track, not the host, so a `transform` of yours on the host leaves it alone.

## Disabled

`disabled` greys the track, the buffer and the fill with `on-surface` at the disabled opacities,and stops the motion, under reduced motion too, such as for a paused upload. The value still shows and still moves. A progress bar has no ARIA disabled state, so nothing is announced: say it in the value text ("Paused").

## Accessibility

- `role="progressbar"`. Determinate, `aria-valuenow`. `aria-valuemin` and `aria-valuemax` are not written: ARIA's defaults are 0 and 100. Indeterminate, no value.
- `aria-valuetext` is the `valueText` input, else the config's `valueText` while determinate. Empty text is dropped, since it would be spoken in place of the percentage.
- It needs a name: `label`, `aria-label` or `aria-labelledby`. Development warns when it has none, unless the bar is `aria-hidden`. Bind them as inputs (`[aria-label]`), not `[attr.aria-label]`, which the bar would overwrite.
- The row above is hidden from assistive technology: the label is read as the name, through `aria-labelledby`, and the value as the value text.
- Set `aria-busy="true"` on the region being loaded.
- Forced colours: a `Highlight` fill and a `GrayText` buffer on a `Canvas` track outlined in `CanvasText`. Disabled, the fill is `GrayText` and the outline too.

## Configuration

```ts
import { provideProgressBarConfig } from '@durusu/ui/progress-bar';

providers: [
    provideProgressBarConfig({
        color: 'tertiary',
        valueText: (value) => `${value}% uploaded`
    })
];
```

| `ProgressBarConfig` | Default     | Notes                                                                                                  |
| ------------------- | ----------- | ------------------------------------------------------------------------------------------------------ |
| `color`             | `'primary'` | A colour role.                                                                                         |
| `valueText`         | unset       | `(value) => string`, spoken as `aria-valuetext`, and shown with `showValue`. Unset, the percentage is. |

Nested providers merge over the ones above them, and a bar's own inputs win over both.

## Theming

```scss
@use '@durusu/ui' as durusu;

.uploads {
    @include durusu.progress-bar-overrides(
        (
            fill-color: durusu.token(tertiary),
            height: 6px
        )
    );
}
```

An unknown token fails the build and lists the valid ones.

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

`indeterminate-duration` is a length, not a system duration: those shrink to `80ms` under reduced motion, which would make the pulse flicker.

Each colour role is a `--<role>` modifier that sets `fill-color` alone, so `success`, `danger` and `warning` are the spec's status fills. All styles sit in `@layer durusu.components`, so unlayered app CSS wins without `!important`.

## With Tailwind

With `@durusu/ui/tailwind` loaded, utilities resolve to Durusu tokens, so utilities and the bar follow the same theme and mode.

- **Style the host with utilities**: place and size it, such as `w-48`. The track keeps its token height whatever the host's.
- **Prefer inputs to classes.** `color` sets the fill; a colour hook changes one value.
- **Reach the tokens as arbitrary properties** on the bar or an ancestor: `class="[--duc-progress-bar-track-color:transparent]"` for a trackless loader.

## Files

| File                        | What it holds                                          |
| --------------------------- | ------------------------------------------------------ |
| `progress-bar.ts`           | `ProgressBar`, over `ProgressBase`                     |
| `progress-bar.html`         | The row above, and the track with its fills            |
| `progress-bar.scss`         | Its styles, in `@layer durusu.components`              |
| `_progress-bar-tokens.scss` | `all-tokens()`, from the design's spec                 |
| `_progress-bar-theme.scss`  | `overrides()`, forwarded as `progress-bar-overrides()` |
| `progress-bar-slots.ts`     | `ProgressBarTrack` and its context                     |
| `progress-bar-types.ts`     | Modes, `animationEnd`'s event                          |
| `progress-bar-config.ts`    | `provideProgressBarConfig()`                           |
| `progress-bar-errors.ts`    | Development messages                                   |
| `progress-bar-module.ts`    | `ProgressBarModule`                                    |

The value, the mode, the value text and `animationEnd` are `ProgressBase`'s, in `@durusu/base/progress`, which the circular progress shares. See `packages/base/progress/PROGRESS.md`.
