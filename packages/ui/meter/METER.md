# Durusu UI — Meter

A measurement within a known range, drawn as a bar: storage used, a battery's charge, a
password's strength. It is a reading, not progress toward an end; that is the progress bar. It is
not an input; that is the slider.

Its sibling `@durusu/ui/circular-meter` draws the same numbers as a ring. Parts of a whole on one bar are `@durusu/ui/meter-group`, and around one ring `@durusu/ui/circular-meter-group`.

```ts
import { MeterModule } from '@durusu/ui/meter';
```

```html
<durusu-meter label="Battery" value="64" low="20" high="50" optimum="100" />
```

`MeterModule` brings `durusu-meter`, which is standalone too. `exportAs: 'durusuMeter'`.

## Anatomy

| Part         | Is                                                                                                                                                                                       |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| track        | The range: 8px high, `radius-full`, in `surface-strong`.                                                                                                                                 |
| fill         | The value's share of the range, from the inline start, with a round leading end.                                                                                                         |
| label, value | The row above: the label at the start in `label-small`, the value and its band at the end in `body-small`, `on-surface-muted`. Without room for both, the value takes a line of its own. |
| threshold    | `low` and `high`, as 2px cuts across the track in `surface`.                                                                                                                             |

A meter has no size.

## Inputs

| Input                           | Default                                |                                                                                   |
| ------------------------------- | -------------------------------------- | --------------------------------------------------------------------------------- |
| `value`                         | `0`                                    | Held between `min` and `max`. A string is read as a number, anything else as `0`. |
| `min`, `max`                    | `0`, `100`                             | A `max` below `min` is raised to it, with a development warning.                  |
| `low`, `high`                   | unset                                  | They cut the range into three bands. Set either and the value is judged.          |
| `optimum`                       | the middle                             | The best value, whose band is the good one.                                       |
| `format`                        | config, `{ maximumFractionDigits: 1 }` | How the value is written: see below.                                              |
| `valueText`                     | the written value and its band         | Shown and said in their place.                                                    |
| `label`                         | none                                   | Drawn above the track, and names the meter.                                       |
| `aria-label`, `aria-labelledby` | none                                   | Name it without a drawn label. `aria-labelledby` takes over from `label`.         |
| `showValue`                     | config, `true`                         | The value and its band at the end of the row.                                     |
| `showThresholds`                | config, `true`                         | `low` and `high` as cuts across the track.                                        |

| Member    |                                                                                           |
| --------- | ----------------------------------------------------------------------------------------- |
| `state()` | A signal: `'none'`, `'optimum'`, `'caution'` or `'critical'`.                             |
| `scale()` | A signal: the numbers made consistent, `{ value, min, max, low, high, optimum, judged }`. |

## Bands

The meter judges the value as the HTML `<meter>` element does, by where `optimum` falls:

| `optimum` falls                | Below `low` | `low` to `high` | Above `high` |
| ------------------------------ | ----------- | --------------- | ------------ |
| below `low`: lower is better   | good        | fair            | poor         |
| between: the middle is best    | fair        | good            | fair         |
| above `high`: higher is better | poor        | fair            | good         |

| State      | Fill      | Written and said |
| ---------- | --------- | ---------------- |
| `none`     | `primary` | "64"             |
| `optimum`  | `success` | "64, good"       |
| `caution`  | `warning` | "35, fair"       |
| `critical` | `danger`  | "12, poor"       |

With neither `low` nor `high` the value is not judged, and the fill is `primary`. The band's word is
always written beside the value, as well as said: green and red share a lightness, so colour alone
cannot tell them apart. The numbers and the judging are shared with the circular meter; see
`packages/base/meter/METER.md`.

## The fill and the thresholds

The fill slides in from the inline start, so right to left it grows from the right. It moves to a
new value, and changes colour, in 250ms on `easing-move`, by a transform alone: nothing is
laid out again, and its leading end stays round.

A threshold is drawn where `low` or `high` is set and falls inside the range; one at an end marks
nothing. It is cut in the surface's colour, so it reads on the fill and the track alike.

Leave out `label` and turn `showValue` off, and only the track is drawn, for a header of your own.
Name the meter with `aria-labelledby`, and write the value and its band in your header.

## Gradients

Two tokens each lay an image, such as a gradient, over a part's colour. Both are `none` by default.

| Token         | Paints                                                                                        |
| ------------- | --------------------------------------------------------------------------------------------- |
| `track-image` | The track.                                                                                    |
| `fill-image`  | The fill. The image spans the whole track and stays put, so the fill uncovers it as it grows. |

```scss
.load {
    @include durusu.meter-overrides(
        (
            fill-image: linear-gradient(to right, #22c55e, #eab308, #ef4444)
        )
    );
}
```

The image covers the band's colour too; the band's word is still written. An image with transparent
parts shows the colour through them. Write a gradient for left to right: right to left the track
mirrors, and the image with it. Forced colours drop both images.

## Custom track

```html
<durusu-meter label="Battery" value="64" low="20" high="50" optimum="100">
    <ng-template meterTrack let-meter>
        @for (from of [0, 25, 50, 75]; track from) {
            <span class="segment" [class.on]="meter.fill > from"></span>
        }
    </ng-template>
</durusu-meter>
```

`<ng-template meterTrack>` draws the whole track, in place of the track and its fill. As
`$implicit` it is given:

| Field   | Is                                                          |
| ------- | ----------------------------------------------------------- |
| `fill`  | The filled share, from 0 to 100.                            |
| `value` | The value, held within the range.                           |
| `state` | How good it is: `none`, `optimum`, `caution` or `critical`. |

`--duc-meter-fill` holds the same share as a percentage, and moves to a new value as the built-in
fill does. Use it for lengths, places and gradient stops, and `fill` for parts that turn on one by one.

The template's box takes the fill's colour, so a drawing in `currentColor` follows the component's
states and forced colours. A drawing in colours of its own handles them itself. The drawing is hidden
from assistive technology, which reads the component. The box is as tall as what
it holds, and no shorter than `height`. Thresholds are the template's to draw.

For a gradient alone, the image tokens above are simpler: they keep the cut, the states and right to left.

## Writing the value

`format` takes `Intl.NumberFormat` options, written in the app's `LOCALE_ID`, or a function
`(value, { min, max }) => string`.

```html
<durusu-meter label="Mailbox" value="42" max="50" [format]="{ style: 'unit', unit: 'gigabyte' }" />
<durusu-meter label="Match" value="0.87" max="1" [format]="{ style: 'percent' }" />
```

With `style: 'percent'` the value is written as its share of the range, so 0 to 1, 0 to 100 and 20
to 80 all read as percentages. Options that `Intl.NumberFormat` refuses write plain numbers, with a
warning in development.

`valueText` is shown and said in place of the value and its band when the numbers alone would not
say enough: "Strong", "92 of 100 GB, almost full".

## Accessibility

- `role="meter"`, with `aria-valuenow`, `aria-valuemin`, `aria-valuemax`, and `aria-valuetext`:
  the written value and its band's word, "64%, good", or your `valueText`.
- Named by `label` through `aria-labelledby`, or by your `aria-label` or `aria-labelledby`. With
  none, a development warning.
- The row and the track are hidden from assistive technology, which hears the name and the value
  text instead. The value is isolated, so that its words keep their order right to left.
- A meter is not a live region: its changes are not announced. For a value people must hear
  change, say it in a status of your own, and give a value that changes on its own a way to pause.
- In forced colours the track is outlined, the fill is `Highlight` and the thresholds `CanvasText`.
  The band is still written.

## Configuration

```ts
providers: [
    provideMeterConfig({ format: { style: 'percent' } }),
    provideMeterLabels({ optimum: 'bon', caution: 'moyen', critical: 'faible' }),
    { provide: LOCALE_ID, useValue: 'fr-FR' }
];
```

| Config, `provideMeterConfig()` | Default                        |
| ------------------------------ | ------------------------------ |
| `format`                       | `{ maximumFractionDigits: 1 }` |
| `showValue`                    | `true`                         |
| `showThresholds`               | `true`                         |

| Labels, `provideMeterLabels()` from `@durusu/base/meter`, re-exported here | Default                                                    |
| -------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `optimum`, `caution`, `critical`                                           | `'good'`, `'fair'`, `'poor'`; an empty word says none      |
| `valueText`                                                                | ``(value, state) => state ? `${value}, ${state}` : value`` |

One `provideMeterLabels()` sets the words of the meter and the circular meter
together: they judge alike, so they speak alike.

## Theming

```scss
.dashboard {
    @include durusu.meter-overrides((
        height: 12px,
        fill-color: durusu.token(tertiary)
    ));
}
```

The mixin sets tokens for its scope: put the class on an element around the meter, not on the
meter itself. An unknown token fails the build.

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).
