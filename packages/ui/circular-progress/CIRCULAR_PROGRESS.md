# Durusu UI — Circular progress

`@durusu/ui/circular-progress`: a circular indicator that something is loading, or how far it has got.

```ts
import { CircularProgress } from '@durusu/ui/circular-progress';
// or, for an NgModule
import { CircularProgressModule } from '@durusu/ui/circular-progress';
```

Given a `value`, the circular progress is determinate: its arc fills clockwise from the top over a track. Given none, it is indeterminate: an arc grows and shrinks as it turns. Name it with what is loading.

```html
<durusu-circular-progress aria-label="Loading members" />

<durusu-circular-progress aria-label="Uploading report" [value]="uploaded()" />
```

It appears only after `300ms`, so a quick load shows nothing. Use it for waits of unknown length, in place. For content whose shape is known, prefer a skeleton; for a task with a known total in a row of its own, the progress bar.

## `<durusu-circular-progress>`

`exportAs: 'durusuCircularProgress'`

| Input             | Type                               | Default           | Notes                                                                                             |
| ----------------- | ---------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------- |
| `value`           | `number`                           | —                 | From 0 to 100, clamped. Set, the circular progress is determinate; unset or unreadable, it turns. |
| `mode`            | `'determinate' \| 'indeterminate'` | from `value`      | Set `'indeterminate'` to turn while a value is held.                                              |
| `size`            | `'small' \| 'medium' \| 'large'`   | config: `medium`  |                                                                                                   |
| `color`           | a colour role, or `'current'`      | config: `primary` | `'current'` takes the content's colour.                                                           |
| `valueText`       | `string`                           | —                 | Spoken in place of the percentage, in either mode: "6 of 10 GB".                                  |
| `aria-label`      | `string`                           | none              | What is loading: "Loading members".                                                               |
| `aria-labelledby` | `string`                           | —                 |                                                                                                   |

| Output         | Payload                        | Notes                                                                               |
| -------------- | ------------------------------ | ----------------------------------------------------------------------------------- |
| `animationEnd` | `CircularProgressAnimationEnd` | `{ value }`: the determinate arc has settled on a new value. See [Motion](#motion). |

An unknown `size` or `color` is dropped, with a development warning. An unknown `mode` is dropped, and the value decides.

What you put between the tags sits in the middle of the ring: see [Inside the ring](#inside-the-ring).

### Sizes

| `size`   | Box  | Stroke | Use                       |
| -------- | ---- | ------ | ------------------------- |
| `small`  | 20px | `2px`  | Inside buttons and fields |
| `medium` | 32px | `3px`  | Inside cards and panels   |
| `large`  | 48px | `4px`  | For a whole page          |

### Colour

The arc is `primary` and the track `surface-strong`; the arc's ends are straight. A colour role recolours the arc alone; the track stays. The track shows only while determinate.

Inside a filled button, or on any coloured ground, set `color="current"`: the arc takes the content's colour, over a 25% wash of it.

```html
<button type="button" [attr.aria-busy]="saving()">
    @if (saving()) {
    <durusu-circular-progress size="small" color="current" aria-label="Saving" />
    } @else {
    <svg aria-hidden="true">…</svg>
    } Save
</button>
```

A small circular progress replaces the button's icon, so the button keeps its width.

### Gradients

Two tokens each lay an image, such as a gradient, over a part's colour. Both are `none` by default.

| Token         | Paints                                                                                              |
| ------------- | --------------------------------------------------------------------------------------------------- |
| `track-image` | The track.                                                                                          |
| `arc-image`   | The arc. The image spans the whole ring and stays put, so the arc uncovers it as it grows or turns. |

```scss
.health {
    @include durusu.circular-progress-overrides(
        (
            arc-image: conic-gradient(#22c55e, #eab308, #ef4444)
        )
    );
}
```

A conic gradient starts at 12 o'clock and runs clockwise, as the arc does, so the arc shows only the gradient's start at a low value and reaches its end at 100. While the circular progress turns, the arc uncovers the part of the ring it passes over. A linear gradient runs across the ring instead. An image with transparent parts shows the arc's colour through them.

Forced colours drop both images.

### Custom track

```html
<durusu-circular-progress size="large" aria-label="Time used" [value]="64">
    <ng-template circularProgressTrack><span class="pie"></span></ng-template>
</durusu-circular-progress>
```

`<ng-template circularProgressTrack>` draws the whole track, in place of the track and its fill. As
`$implicit` it is given:

| Field           | Is                                                                    |
| --------------- | --------------------------------------------------------------------- |
| `fill`          | The filled share, from 0 to 100.                                      |
| `indeterminate` | Whether progress is unknown, which the template draws in its own way. |

`--duc-circular-progress-fill` holds the same share as a percentage, and moves to a new value as the built-in
fill does. Use it for lengths, places and gradient stops, and `fill` for parts that turn on one by one.

The template's box takes the fill's colour, so a drawing in `currentColor` follows the component's
states and forced colours. A drawing in colours of its own handles them itself. The drawing is hidden
from assistive technology, which reads the component. The box is the ring's, as a
grid, so a single element fills it. `animationEnd` follows the property.

While progress is unknown the template draws its own motion, such as an arc that changes colour as it
turns. Slow it or stop it under `prefers-reduced-motion`.

For a gradient alone, the image tokens above are simpler: they keep the cut and the states.

### Inside the ring

What you put between the tags is centred in the ring: the value, an icon or an emoji. It is `label-small` in `on-surface`, set by the `content-font` and `content-text-color` tokens, and takes the content's colour with `color="current"`.

```html
<durusu-circular-progress size="large" aria-label="Storage used" [value]="used()">
    {{ used() }}
</durusu-circular-progress>
```

The large ring leaves 40px inside its stroke, enough for two digits. For more, raise `large-size`. Assistive technology reads the name and the value, never what is inside the ring, so keep it to what the value already says, or set `valueText`.

## Motion

- **Indeterminate**: an arc that grows from 10° to 280° and shrinks again as it turns. Its tail turns while its head stays mirrored about 12 o'clock, a group steps it round in eight eased 135° steps, and the whole turns linearly underneath. The three run at fixed ratios of `rotation-duration` (×0.85, ×3.4 and ×1, on `cubic-bezier(0.4, 0, 0.2, 1)`), so their cycles meet seamlessly. It is one vector circle with straight ends, drawn afresh each frame, so it stays sharp at any size and pixel density. The track is hidden.
- **Determinate**: the arc moves to each new value in 250ms on `easing-move`, as the progress bar's fill does. `animationEnd` fires when it lands, once for the value it lands on. The arc is drawn all the way: it shrinks to nothing on its way to 0 and closes the ring on its way to 100.
- **Between them**: the arc keeps its place while it turns, so it returns to its value without moving, and `animationEnd` fires. A value that changes as it returns still moves.
- At 0% the track is one unbroken ring, and at 100% the arc is; between, the track runs a hundredth of the ring under each end of the arc, so no seam shows where they meet.

The page's motion state, `data-durusu-motion` on the root:

- `reduced`: the turn slows to three times its length. A circular progress is slowed, never stopped: a still one reads as broken. The determinate arc follows the system's shortened durations.
- `disabled` (`provideMotionConfig({ animationsDisabled: true })`, or `NoopAnimations`): nothing moves, and the circular progress shows at once. An indeterminate circular progress draws its whole ring. `animationEnd` still fires for each value.
- unset: `prefers-reduced-motion: reduce` counts as `reduced`.

`animationEnd` does not depend on a transition running. With animations off, an `arc-duration` of `0s`, or a circular progress that is not rendered (`display: none`), no transition runs, and the value is reported two frames after it is set.

## Accessibility

- `role="progressbar"`. Determinate, `aria-valuenow`. `aria-valuetext` is the `valueText` input, else the config's `valueText` while determinate; empty text is dropped. `aria-valuemin` and `aria-valuemax` are not written: ARIA's defaults are 0 and 100. Indeterminate, no value.
- It needs a name: `aria-label` or `aria-labelledby`. Development warns when it has none, unless it is `aria-hidden="true"`, as in a busy button that names itself. Bind them as `[aria-label]`, not `[attr.aria-label]` which the circular progress would overwrite.
- Set `aria-busy="true"` on the region being loaded.
- Until it shows, after `300ms`, it is hidden from assistive technology too, so a quick load announces nothing.
- Forced colours: the arc is `Highlight`, the track `GrayText`.
- A circular progress has no reading direction: it fills clockwise under RTL too.

## Configuration

```ts
import { provideCircularProgressConfig } from '@durusu/ui/circular-progress';

providers: [
    provideCircularProgressConfig({
        size: 'small',
        valueText: (value) => `${value}% uploaded`
    })
];
```

| `CircularProgressConfig` | Default     | Notes                                                                      |
| ------------------------ | ----------- | -------------------------------------------------------------------------- |
| `color`                  | `'primary'` | A colour role, or `'current'`.                                             |
| `size`                   | `'medium'`  |                                                                            |
| `valueText`              | unset       | `(value) => string`, spoken as `aria-valuetext`. Unset, the percentage is. |

Nested providers merge over the ones above them, and a circular progress's own inputs win over both.

## Theming

```scss
@use '@durusu/ui' as durusu;

.uploads {
    @include durusu.circular-progress-overrides(
        (
            arc-color: durusu.token(tertiary),
            medium-stroke-width: 2px
        )
    );
}
```

An unknown token fails the build and lists the valid ones.

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

`rotation-duration` is the base that lands the ×0.85 and ×3.4 cycles on whole milliseconds (1333ms, 5332ms). It is a length, not a system duration: those shrink to `80ms` under reduced motion, which would spin the arc faster, so the circular progress slows by `reduced-motion-multiplier` instead. Set `show-delay: 0s` for a circular progress that must show at once.

Each colour role is a `--<role>` modifier that sets `arc-color` alone. All styles sit in `@layer durusu.components`, so unlayered app CSS wins without `!important`.

## With Tailwind

With `@durusu/ui/tailwind` loaded, utilities resolve to Durusu tokens, so utilities and the circular progress follow the same theme and mode.

- **Prefer inputs to classes.** `size` sets the box and the stroke together; a `size-*` utility changes the box alone. Prefer `color` to a `text-*` utility for a colour role.
- **Reach the tokens as arbitrary properties** on the circular progress or an ancestor: `class="[--duc-circular-progress-track-color:transparent]"`.

## Files

| File                             | What it holds                                               |
| -------------------------------- | ----------------------------------------------------------- |
| `circular-progress.ts`           | `CircularProgress`, over `ProgressBase`                     |
| `circular-progress.html`         | The drawing: paint cut to a track and an arc                |
| `circular-progress.scss`         | Its styles, in `@layer durusu.components`                   |
| `_circular-progress-tokens.scss` | `all-tokens()`, from the design's spec                      |
| `_circular-progress-theme.scss`  | `overrides()`, forwarded as `circular-progress-overrides()` |
| `circular-progress-slots.ts`     | `CircularProgressTrack` and its context                     |
| `circular-progress-types.ts`     | Modes, colours, `animationEnd`'s event                      |
| `circular-progress-config.ts`    | `provideCircularProgressConfig()`                           |
| `circular-progress-errors.ts`    | Development messages                                        |
| `circular-progress-module.ts`    | `CircularProgressModule`                                    |

The value, the mode, the value text and `animationEnd` are `ProgressBase`'s, in `@durusu/base/progress`, which the progress bar shares. See `packages/base/progress/PROGRESS.md`.

### The drawing

A stroke takes a colour but no image, so each shape is drawn into an SVG `<mask>` that cuts it out of a box of paint: the track, the arc, and the turning arc. The box takes the part's colour and, over it, its image. Every circular progress gives its masks IDs of their own.
