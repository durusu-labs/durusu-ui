# Durusu UI — Circular meter

A measurement within a known range, drawn as a ring, for a single headline figure: a goal's progress on a card, a quota used, a score. It is a reading, not a control; the control drawn on an arc is the radial slider.

Its sibling `@durusu/ui/meter` draws the same numbers as a bar. Parts of a whole around one ring are `@durusu/ui/circular-meter-group`. To compare several values, use meters or a chart.

```ts
import { CircularMeterModule } from '@durusu/ui/circular-meter';
```

```html
<durusu-circular-meter label="Profile complete" value="64" />
```

`CircularMeterModule` brings `durusu-circular-meter`, which is standalone too. `exportAs: 'durusuCircularMeter'`.

## Anatomy

| Part      | Is                                                                                                           |
| --------- | ------------------------------------------------------------------------------------------------------------ |
| track     | The whole ring, in `surface-strong`.                                                                         |
| fill      | The value's share of the range, clockwise from the top, with round ends.                                     |
| value     | The written number, in the middle of the ring: `title-medium`, `title-large` large, in `on-surface`.         |
| caption   | After the value, on its line: the band's word while the value is judged. `label-medium`, `on-surface-muted`. |
| icon      | Yours, in the middle of the ring in place of the value: see [An icon in the ring](#an-icon-in-the-ring).     |
| label     | Under the ring, or inside it under the value. `label-medium`, `on-surface-muted`.                            |
| threshold | `low` and `high`, as 2px cuts across the band in `surface`.                                                  |

The number is always written. The value and its caption are one line, scaled down where it is wider than the ring's inside, to three fifths of its size at the least; longer words are then cut short. A small ring writes its label beside it, at the inline end.

## Sizes

| `size`   | Ring   | Stroke | Value          |
| -------- | ------ | ------ | -------------- |
| `small`  | `4rem` | 6px    | `title-small`  |
| `medium` | `6rem` | 6px    | `title-medium` |
| `large`  | `9rem` | 8px    | `title-large`  |

## Inputs

| Input                           | Default                                |                                                                                                           |
| ------------------------------- | -------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `value`                         | `0`                                    | Held between `min` and `max`. A string is read as a number, anything else as `0`.                         |
| `min`, `max`                    | `0`, `100`                             | A `max` below `min` is raised to it, with a development warning.                                          |
| `low`, `high`                   | unset                                  | They cut the range into three bands. Set either and the value is judged.                                  |
| `optimum`                       | the middle                             | The best value, whose band is the good one.                                                               |
| `format`                        | config, `{ maximumFractionDigits: 1 }` | How the value is written: see below.                                                                      |
| `valueText`                     | the written value and its band         | Said in place of the value and its band. It is not drawn.                                                 |
| `label`                         | none                                   | Drawn, and names the meter.                                                                               |
| `aria-label`, `aria-labelledby` | none                                   | Name it without a drawn label. `aria-labelledby` takes over from `label`.                                 |
| `size`                          | config, `'medium'`                     | `'small'`, `'medium'` or `'large'`. Anything else is dropped, with a development warning.                 |
| `labelPosition`                 | config, `'below'`                      | `'below'` the ring, or `'inside'` it under the value. A small ring writes its label beside it either way. |
| `showThresholds`                | config, `true`                         | `low` and `high` as cuts across the band.                                                                 |

| Member    |                                                                                           |
| --------- | ----------------------------------------------------------------------------------------- |
| `state()` | A signal: `'none'`, `'optimum'`, `'caution'` or `'critical'`.                             |
| `scale()` | A signal: the numbers made consistent, `{ value, min, max, low, high, optimum, judged }`. |

## Bands

The circular meter judges the value as the HTML `<meter>` element does, by where `optimum` falls:

| `optimum` falls                | Below `low` | `low` to `high` | Above `high` |
| ------------------------------ | ----------- | --------------- | ------------ |
| below `low`: lower is better   | good        | fair            | poor         |
| between: the middle is best    | fair        | good            | fair         |
| above `high`: higher is better | poor        | fair            | good         |

| State      | Fill      | Caption | Said       |
| ---------- | --------- | ------- | ---------- |
| `none`     | `primary` | none    | "64"       |
| `optimum`  | `success` | "good"  | "64, good" |
| `caution`  | `warning` | "fair"  | "35, fair" |
| `critical` | `danger`  | "poor"  | "12, poor" |

With neither `low` nor `high` the value is not judged, and the fill is `primary`. The band's word is written after the value as well as said, so that colour is never the only sign. The numbers and the judging are shared with the meter; see `packages/base/meter/METER.md`.

## The fill and the thresholds

The fill runs clockwise from the top, right to left too: a ring reads as a clock face, which does not mirror. It grows from zero when the ring first appears, and moves to each new value after, in 400ms on `easing-move`; the theme shortens it under reduced motion. At zero no fill is drawn, so its round ends leave no dot.

The track draws only the part of the ring the fill leaves, so the fill's edges never blend into the track under them. A threshold is cut where `low` or `high` is set and falls inside the range; one at an end marks nothing. It is cut in the surface's colour, so it reads on the fill and the track alike.

## Gradients

Two tokens each lay an image, such as a gradient, over a part's colour. Both are `none` by default.

| Token         | Paints                                                                                       |
| ------------- | -------------------------------------------------------------------------------------------- |
| `track-image` | The track.                                                                                   |
| `fill-image`  | The fill. The image spans the whole ring and stays put, so the fill uncovers it as it grows. |

```scss
.load {
    @include durusu.circular-meter-overrides(
        (
            fill-image: conic-gradient(#22c55e, #eab308, #ef4444),
            stroke-linecap: butt
        )
    );
}
```

A conic gradient starts at the top and runs clockwise, as the fill does. A round end reaches back past the top, into the gradient's end, so give the fill square ends, or end the gradient in its first colour. The image covers the band's colour too; the band's word is still written. Forced colours drop both images.

## An icon in the ring

```html
<durusu-circular-meter label="Phone" value="82" [format]="percent">
    <ng-template circularMeterIcon><durusu-icon name="smartphone" /></ng-template>
</durusu-circular-meter>
```

`<ng-template circularMeterIcon>` draws an icon in the middle of the ring, to show what is measured, such as the device a battery is in. The value and the band's word are then written outside it, over the label: under the ring, or beside a small one. `labelPosition` has no effect.

The template is given the value as `$implicit`, and the `state`, for an icon that changes with them:

```html
<ng-template circularMeterIcon let-state="state">
    <durusu-icon [name]="state === 'critical' ? 'battery-low' : 'battery'" />
</ng-template>
```

The icon is as large as the size's `icon-size` token: 1.5, 2.25 or 3.5rem. A `durusu-icon` and an emoji take it, as does an `svg` measured in `em`. `icon-color` colours it. The icon is hidden from assistive technology, so name the meter in words.

## Custom track

```html
<durusu-circular-meter label="Shared drive" value="64">
    <ng-template circularMeterTrack><span class="pie"></span></ng-template>
</durusu-circular-meter>
```

`<ng-template circularMeterTrack>` draws the whole track, in place of the track and its fill. As
`$implicit` it is given:

| Field   | Is                                                          |
| ------- | ----------------------------------------------------------- |
| `fill`  | The filled share, from 0 to 100.                            |
| `value` | The value, held within the range.                           |
| `state` | How good it is: `none`, `optimum`, `caution` or `critical`. |

`--duc-circular-meter-fill` holds the same share as a percentage, and moves to a new value as the built-in fill does. Use it for lengths, places and gradient stops, and `fill` for parts that turn on one by one.

The template's box takes the fill's colour, so a drawing in `currentColor` follows the component's states and forced colours. A drawing in colours of its own handles them itself. The drawing is hidden from assistive technology, which reads the component. The box is the ring's, as a grid, so a single element fills it. Thresholds are the template's to draw.

The value is written over the drawing, and fitted inside the size's `stroke-width`: set that token to a thicker drawing's width, and keep a drawing that fills the middle faint.

For a gradient alone, the image tokens above are simpler: they keep the cut and the states.

## Writing the value

`format` takes `Intl.NumberFormat` options, written in the app's `LOCALE_ID`, or a function
`(value, { min, max }) => string`.

```html
<durusu-circular-meter label="Mailbox" value="42" max="50" [format]="{ style: 'unit', unit: 'gigabyte' }" />
<durusu-circular-meter label="Match" value="0.87" max="1" [format]="{ style: 'percent' }" />
```

With `style: 'percent'` the value is written as its share of the range, so 0 to 1, 0 to 100 and 20 to 80 all read as percentages. Options that `Intl.NumberFormat` refuses write plain numbers, with a warning in development.

`valueText` is said in place of the value and its band, when they would not say enough: "3 of 5 tasks". It is not drawn: the ring has room for a short number, so write that with `format`.

```html
<durusu-circular-meter
    label="Onboarding"
    value="3"
    max="5"
    valueText="3 of 5 tasks"
    [format]="ofMax"
/>
```

```ts
readonly ofMax: MeterFormat = (value, { max }) => `${value}/${max}`;
```

## Accessibility

- `role="meter"`, with `aria-valuenow`, `aria-valuemin`, `aria-valuemax`, and `aria-valuetext`: the written value and its band's word, "64%, good", or your `valueText`.
- Named by `label` through `aria-labelledby`, or by your `aria-label` or `aria-labelledby`, such as a card's heading. With none, a development warning.
- The ring and its text are hidden from assistive technology, which hears the name and the value text instead. The value and the caption are isolated, so that their words keep their order right to left.
- A meter is not a live region: its changes are not announced. For a value people must hear change, say it in a status of your own, and give a value that changes on its own a way to pause.
- In forced colours the track is `GrayText`, the fill `Highlight` and the cuts `Canvas`. The band is still written.

## Configuration

```ts
providers: [
    provideCircularMeterConfig({ size: 'large', labelPosition: 'inside' }),
    provideMeterLabels({ optimum: 'bon', caution: 'moyen', critical: 'faible' })
];
```

| Config, `provideCircularMeterConfig()` | Default                        |
| -------------------------------------- | ------------------------------ |
| `size`                                 | `'medium'`                     |
| `labelPosition`                        | `'below'`                      |
| `format`                               | `{ maximumFractionDigits: 1 }` |
| `showThresholds`                       | `true`                         |

| Labels, `provideMeterLabels()` from `@durusu/base/meter`, re-exported here | Default                                                          |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `optimum`, `caution`, `critical`                                           | `'good'`, `'fair'`, `'poor'`; an empty word says and writes none |
| `valueText`                                                                | ``(value, state) => state ? `${value}, ${state}` : value``       |

One `provideMeterLabels()` sets the words of the meter and the circular meter
together: they judge alike, so they speak alike.

## Theming

```scss
.goals {
    @include durusu.circular-meter-overrides((
        medium-stroke-width: 12px,
        stroke-linecap: butt,
        fill-color: durusu.token(tertiary)
    ));
}
```

The mixin sets tokens for its scope: put the class on an element around the circular meter, not on the circular meter itself. An unknown token fails the build.

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

`label-gap` is the space between the ring and its label under it, or beside a small ring. `label-text-color` and `label-*` type the caption too.
