# Durusu UI — Radial slider

A slider on a circle: a thumb that moves round an arc to pick a bounded number, where a slider has no room, or where the metaphor is a dial: a volume, a gain, a pan, a temperature.

```ts
import { RadialSliderModule } from '@durusu/ui/radial-slider';
```

```html
<durusu-radial-slider label="Volume" [(value)]="volume" />
<durusu-radial-slider label="Target" [displayWith]="celsius" min="10" max="30" step="0.5" [(value)]="target" />
<durusu-radial-slider label="Gain" [displayWith]="decibels" min="-12" max="12" origin="0" [(value)]="gain" />
<durusu-radial-slider label="Threshold" formControlName="threshold" />
```

```ts
readonly celsius: RadialSliderDisplayFn = () => '°C';
readonly decibels: RadialSliderDisplayFn = () => 'dB';
```

`RadialSliderModule` brings `durusu-radial-slider`, which is standalone too. `exportAs: 'durusuRadialSlider'`.

The arc sweeps 270° with the gap at the bottom: a `surface-strong` track and a `primary` fill, with round ends, from `min` (or `origin`) to the value, where the slider's thumb sits. The value is always written in the middle, with `displayWith`'s words under it; the `label` is under the dial. Each takes its size's step of the type scale: a small dial writes `title-small`, `body-small` and `label-small`, a large one `title-large`, `body-large` and `label-large`. A small dial has no room for two lines inside the thumb's path, so its words sit in the arc's gap at the bottom, as a gauge's unit does; keep them short there, a unit such as `dB` or `ms`, as longer words are cut short. A value that only shows, and is never set, is a circular meter; for a value on a line, use the slider.

## The radial slider

| Input                                               | Default                                     |                                                                                                                                                                                                                                                                                                                                                                             |
| --------------------------------------------------- | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `[(value)]`                                         | `0`                                         | The value. A value off a step or outside the range is shown on the nearest step, and not written back.                                                                                                                                                                                                                                                                      |
| `min`, `max`                                        | `0`, `100`                                  | A `max` below `min` is raised to it, with a warning in development.                                                                                                                                                                                                                                                                                                         |
| `step`                                              | `1`                                         | The values between: every `step` from `min`. An arrow key moves one step, Page Up and Page Down ten. A step that never moves is `1`, with a warning. When the range is no whole number of steps, the last step under `max` is the top, as a native range input's.                                                                                                           |
| `origin`                                            | `min`                                       | Where the fill starts. In the middle of the range it runs either way: a pan, a gain about zero.                                                                                                                                                                                                                                                                             |
| `format`                                            | config, `{ maximumFractionDigits: 2 }`      | `Intl.NumberFormat` options, written in the app's `LOCALE_ID`, or a function `(value, { min, max }) => string`. With `style: 'percent'` the value is written as its share of the range.                                                                                                                                                                                     |
| `displayWith`                                       | `null`                                      | A `RadialSliderDisplayFn`, `(value: number) => string`, that gives the words written under the value and said after it, as the autocomplete's and the picklist's `displayWith` give an item's text. A unit, `() => 'dB'`, or words that change with the value, `(pan) => pan < 0 ? 'L' : 'R'`. It is given the value as shown, on its step. An empty string writes nothing. |
| `valueText`                                         | the written value and `displayWith`'s words | Said in their place: "Centre", "20 left", "Fan speed high".                                                                                                                                                                                                                                                                                                                 |
| `label`                                             | none                                        | Written under the radial slider, and its accessible name.                                                                                                                                                                                                                                                                                                                   |
| `aria-label`, `aria-labelledby`, `aria-describedby` | none                                        | A name without a visible label, and a description, such as an error message.                                                                                                                                                                                                                                                                                                |
| `size`                                              | config, `'medium'`                          | `small`, `medium` or `large`: 4, 6 or 9rem across.                                                                                                                                                                                                                                                                                                                          |
| `wheel`                                             | config, `false`                             | Whether the wheel steps the radial slider while it has focus.                                                                                                                                                                                                                                                                                                               |
| `disabled`                                          | `false`                                     | Out of the tab order, greyed, and not turned. Or by the form.                                                                                                                                                                                                                                                                                                               |
| `readonly`                                          | `false`                                     | Focusable and read, but not turned. Or by a signal form's rule.                                                                                                                                                                                                                                                                                                             |
| `errorState`                                        | the form's                                  | Shows the invalid state, or not, whatever the form says.                                                                                                                                                                                                                                                                                                                    |
| `showErrors`                                        | the forms config's                          | When an invalid radial slider shows its errors.                                                                                                                                                                                                                                                                                                                             |
| `tabIndex`                                          | `0`                                         | The dial's place in the tab order.                                                                                                                                                                                                                                                                                                                                          |

| Output          |                                                                                                                                                    |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `(valueChange)` | Every change: each step of a drag, a key or the wheel.                                                                                             |
| `(valueCommit)` | The value once a change is done: a drag released, a key or a wheel step. Never for a value you set, and not for a drag that ends where it started. |

| Member            |                              |
| ----------------- | ---------------------------- |
| `errorState()`    | Whether it shows as invalid. |
| `focus(options?)` | Focuses the dial.            |

| Template                              | Draws                                                                          |
| ------------------------------------- | ------------------------------------------------------------------------------ |
| `<ng-template radialSliderThumb>`     | The thumb, in place of the disc and its shadow: an emoji, a picture, anything. |
| `<ng-template radialSliderThumbIcon>` | An icon on the disc, in the disc's content colour.                             |

Both are given a `RadialSliderThumbContext`: the value as `$implicit`, and whether the thumb is `pressed`. See [Custom thumb](#custom-thumb).

## Turning it

| With                | Does                                                                                                                                                                                           |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A press on the dial | Moves the thumb to the pointer's angle round the centre, in 250ms. A press on the thumb grabs it where it lands, with no jump.                                                                 |
| A drag              | The thumb follows the pointer's angle round the arc, at once: clockwise raises the value, anticlockwise lowers it. The pointer is captured, so the drag may leave the dial.                    |
| A drag into the gap | The thumb takes the nearer end, and holds it as the pointer crosses the gap to the other end, until the pointer comes back round onto the arc.                                                 |
| ↑, →                | A step up.                                                                                                                                                                                     |
| ↓, ←                | A step down.                                                                                                                                                                                   |
| Page Up, Page Down  | Ten steps up or down.                                                                                                                                                                          |
| Home, End           | `min`, `max`.                                                                                                                                                                                  |
| The wheel           | A step per notch, while the radial slider has focus and `wheel` is on. A trackpad's stream of small moves adds up to a step per notch's distance. Off, or unfocused, the page scrolls as ever. |

A press in the very centre, where no angle can be read, leaves the value. Only the dial's circle takes the pointer, so a press outside it, or on a neighbour, is not the dial's. A key held with Ctrl, Alt or Meta, such as Alt and ← to go back, is left to the browser. One pointer turns the dial at a time. When the page scrolls under a drag, the thumb follows the dial where it now is. A dial disabled or made read-only under a press lets go of it at once. A radial slider does not mirror right to left: the fill runs clockwise, and → raises it, in either direction of text. A finger moves the thumb, not the page: the dial takes no scroll or zoom of its own.

A value set by a key, the wheel, a press off the thumb or a binding moves the thumb and the fill there together, round the arc, in 250ms on `easing-move`.

## States

- The thumb is the slider's: a 20px `primary` disc (12px on `small`) with `elevation-1`. The text inside keeps within the thumb's path, and a value too wide for it is cut short.
- Hover over the dial lays a state layer of `on-primary` at `opacity-hover` on the thumb; a press, at `opacity-press`. Not on a disabled or read-only radial slider.
- Keyboard focus rings the thumb, as the slider's. A press that focuses it shows no ring, until a key.
- Invalid turns the fill and the thumb `danger` on a `danger-container` track, as the slider's.
- Disabled turns the track, the fill and the thumb `on-surface` at `opacity-disabled-container` and `opacity-disabled-content`, takes the thumb's shadow, and fades the value, `displayWith`'s words and the label.

## Forms

It is a control value accessor: `ngModel`, `formControlName`, `[formControl]`, and a signal form's `[formField]`. The form writes it and disables it; each change marks it dirty, and it is touched when focus leaves it. A value the form writes off a step or the range is shown on the nearest step and not written back; `null` shows `min`.

Show an error with the form's validators, or with `errorState`, and point `aria-describedby` at its message.

## In a field

Put the radial slider in a [`<durusu-field>`](../field/FIELD.md) to give it a visible label, hints and errors. It connects to the field by itself: the dial is named by the field's label, before its own `label`, and described by the field's hints or errors. Its own `aria-labelledby` and `aria-describedby` come first.

```html
<durusu-field>
    <label fieldLabel>Gain</label>
    <durusu-radial-slider formControlName="gain" />
</durusu-field>
```

## Accessibility

- The dial is a `slider`, with `aria-valuenow`, `-valuemin`, `-valuemax` and `aria-valuetext`: the written value and `displayWith`'s words, "21.5 °C", or your `valueText`. The drawing and the written value are hidden from assistive technology, which reads the value text.
- Named by `label`, through `aria-labelledby`, or by your `aria-label` or `aria-labelledby`. With none, a development warning. The host carries no name or tab stop of its own.
- `aria-disabled`, `aria-readonly` and `aria-invalid` follow its states.
- The dial is at least 4rem across, past the 1.5rem hit area.
- In forced colours the track is `GrayText`, the fill and the thumb `Highlight` (`GrayText` when disabled), and the focus ring `CanvasText`.

## Configuration

```ts
providers: [provideRadialSliderConfig({ size: 'small', wheel: true })];
```

| `provideRadialSliderConfig()` | Default                        |
| ----------------------------- | ------------------------------ |
| `size`                        | `'medium'`                     |
| `format`                      | `{ maximumFractionDigits: 2 }` |
| `wheel`                       | `false`                        |

Nested providers merge over the ones above them, and a radial slider's own inputs win over both.

## Custom thumb

```html
<durusu-radial-slider label="Time of day" [max]="24" [(value)]="hour">
    <ng-template radialSliderThumb let-value>{{ value < 6 || value > 19 ? '🌙' : '☀️' }}</ng-template>
</durusu-radial-slider>

<durusu-radial-slider label="Brightness" [(value)]="brightness">
    <ng-template radialSliderThumbIcon><durusu-icon name="sparkles" aria-hidden="true" /></ng-template>
</durusu-radial-slider>
```

`radialSliderThumb` replaces the disc and its shadow. The template is drawn centred on the thumb's place on the arc, in a box as large as the size's `thumb-size`, with that font size, so an emoji is as tall as the thumb. An emoji or a text written straight into the template is centred by what is drawn, whatever the font, and an element by its box, also when it is larger than the thumb. `radialSliderThumbIcon` keeps the disc and draws on it, in `thumb-icon-color` at `thumb-icon-size`, three fifths of the thumb unless set. When both are given, `radialSliderThumb` wins. The drawing is hidden from assistive technology, which reads the dial. A disabled radial slider fades the page's thumb to `disabled-thumb-opacity`.

## Gradients

```scss
.load {
    @include durusu.radial-slider-overrides(
        (
            fill-image:
                conic-gradient(from 225deg, #22c55e, #eab308 135deg, #ef4444 270deg 315deg, #22c55e 315deg)
        )
    );
}
```

`track-image` and `fill-image` paint any CSS image over `track-color` and `fill-color`, cut to their arcs. Each spans the whole dial, so the fill uncovers its gradient as it turns. For a track that is all gradient, set `track-image` and a `fill-color` of `transparent`.

A conic gradient follows the arc. It starts at the sweep's start, `from 225deg` for the default 270° sweep, and its colours end at the sweep, `270deg`. The rest of the circle is the gap: hold the last colour for the first half of it and the first colour for the second, as above, so that each round end of the arc keeps its own colour. The images follow round ends; with a `stroke-linecap` of `butt`, keep to the colours.

A disabled or invalid radial slider drops the image for the state's colour, as does forced colours.

## Custom track

```html
<durusu-radial-slider label="Focus" [(value)]="focus">
    <ng-template radialSliderTrack let-track>
        @for (at of marks; track at) {
            <span class="mark" [class.on]="at <= track.end" [style.--at]="at / 100"></span>
        }
    </ng-template>
</durusu-radial-slider>
```

```scss
// A layer over the box, turned to its angle, with a line at the top.
.mark {
    position: absolute;
    inset: 0;
    opacity: 0.2;
    rotate: calc(
        var(--duc-radial-slider-start-angle) + var(--at) * var(--duc-radial-slider-sweep-angle)
    );

    &.on {
        opacity: 1;
    }

    &::before {
        position: absolute;
        top: 0;
        left: 50%;
        inline-size: 3px;
        block-size: 1rem;
        background: currentColor;
        translate: -50% -50%;
        content: '';
    }
}
```

`<ng-template radialSliderTrack>` draws the whole track, in place of the track and its fill. As
`$implicit` it is given:

| Field      | Is                                     |
| ---------- | -------------------------------------- |
| `start`    | Where the fill starts, from 0 to 100.  |
| `end`      | Where it ends, from 0 to 100.          |
| `disabled` | Whether the radial slider is disabled. |
| `invalid`  | Whether it shows as invalid.           |

`--duc-radial-slider-fill-start` and `--duc-radial-slider-fill-end` hold the same places as percentages, and
follow the thumb through a drag and a transition. Use them for lengths, places and gradient stops, and
the numbers for parts that turn on one by one.

The template's box takes the fill's colour, so a drawing in `currentColor` follows the component's
states and forced colours. A drawing in colours of its own handles them itself. The drawing is hidden
from assistive technology, which reads the component.

The centre of the thumb runs along the edge of the box's circle, at every size, so what is centred on
that edge is under the thumb. The box also holds the angles, clockwise from twelve o'clock as
`rotate()` counts them, for any `sweep`:

| Property                               | Is                                      |
| -------------------------------------- | --------------------------------------- |
| `--duc-radial-slider-start-angle`      | Where the track starts.                 |
| `--duc-radial-slider-sweep-angle`      | How far it runs.                        |
| `--duc-radial-slider-fill-start-angle` | Where the fill starts.                  |
| `--duc-radial-slider-fill-end-angle`   | Where it ends, both moving with a drag. |

The thumb, the text, the keys and the drag stay the radial slider's.

For a gradient alone, the image tokens above are simpler: they keep the cut and the states.

## Theming

```scss
.synth {
    @include durusu.radial-slider-overrides(
        (
            sweep: 300,
            medium-stroke-width: 10px,
            fill-color: durusu.token(tertiary)
        )
    );
    @include durusu.focus-ring-overrides((color: durusu.token(tertiary)));
}
```

The mixin sets tokens for its scope: put the class on an element round the radial sliders. An unknown token fails the build.

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

The colour tokens end in `-color`; a state or a size is a prefix: `disabled-thumb-color`, `large-size`.
