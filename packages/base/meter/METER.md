# Durusu Base — Meter

`@durusu/base/meter` is the entry point for showing a measured value within a range and saying
how good it is, as the HTML `<meter>` element does. It holds the numbers, the judging, the
written value and the accessible name, with no drawing. The meter, the circular meter and the
meter group each draw over it, so none of them depends on another.

Apps use the labels and the types. The rest is for building a meter.

```ts
import { provideMeterLabels } from '@durusu/base/meter';
```

| Export                                                                     | Is                                                                                                                                                               |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `provideMeterLabels()`, `MeterLabelsConfig`                                | The words `optimum`, `caution` and `critical` say, by default "good", "fair" and "poor", and `valueText`, which joins the value and its word.                    |
| `MeterState`, `MeterRegion`, `MeterRange`, `MeterFormat`, `MeterThreshold` | The shared types.                                                                                                                                                |
| `MeterDefaults`                                                            | What every judging package's config holds: `format` and `showThresholds`.                                                                                        |
| `MeterBase`                                                                | `@docs-private`. The inputs, judging, written value, thresholds and accessible name every judging meter shares.                                                  |
| `resolveScale()`, `regionOf()`, `regionStates()`, `stateOf()`              | Pure functions for the numbers: a `MeterScaleInput` made consistent as a `MeterScale`, the region a number falls in, and how good each region and the value are. |
| `numberWriter()`                                                           | Creates the `MeterNumberWriter` that writes a meter's numbers. The radial slider and the meter group use it too.                                                 |

Where a number sits along a range is `fractionOf()` in `@durusu/base/utils`.

## The numbers

| Input         | Default    |                                                                                                        |
| ------------- | ---------- | ------------------------------------------------------------------------------------------------------ |
| `value`       | `0`        | Held between `min` and `max`. A string is read as a number, and anything else is `0`.                  |
| `min`, `max`  | `0`, `100` | A `max` below `min` is raised to it.                                                                   |
| `low`, `high` | unset      | They cut the range into three regions. `low` is held in the range, and `high` between `low` and `max`. |
| `optimum`     | the middle | The best value, whose region is the good one.                                                          |

These are the HTML `<meter>` element's rules, and its judging:

| `optimum` falls                | Below `low` | `low` to `high` | Above `high` |
| ------------------------------ | ----------- | --------------- | ------------ |
| below `low`: lower is better   | good        | fair            | poor         |
| between: the middle is best    | fair        | good            | fair         |
| above `high`: higher is better | poor        | fair            | good         |

`low` and `high` themselves are in the middle region. With neither set, the value is not judged:
its state is `none`, and the styled meters draw the bar or arc in primary.

| State      | Colour in the styled meters | Said        |
| ---------- | --------------------------- | ----------- |
| `none`     | primary                     | the value   |
| `optimum`  | success                     | "64%, good" |
| `caution`  | warning                     | "72%, fair" |
| `critical` | danger                      | "10%, poor" |

## Writing the value

`format` takes `Intl.NumberFormat` options, written in the app's `LOCALE_ID`, or a function
`(value, { min, max }) => string`.

```html
<durusu-meter label="Mailbox" value="42" max="50" [format]="{ style: 'unit', unit: 'gigabyte' }" />
<durusu-meter label="Match" value="0.87" max="1" [format]="{ style: 'percent' }" />
```

With `style: 'percent'`, the value is written as its share of the range, so 0 to 1, 0 to 100 and
20 to 80 all read as percentages. Options that `Intl.NumberFormat` refuses write plain numbers,
with a warning in development.

The written value is said too, with the state's word. `valueText` is said in its place when the
numbers alone would not say enough, such as "3 of 5 stars".
