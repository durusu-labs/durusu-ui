# Durusu UI — Slider

`<durusu-slider>` picks a number, or a range, by dragging along a track. Use it when the exact number matters less than where it sits; pair it with a number input when it matters.

```html
<durusu-slider aria-label="Volume" [(value)]="volume" />

<durusu-slider
  range
  startLabel="Minimum price"
  endLabel="Maximum price"
  [max]="500"
  [step]="10"
  [(value)]="price"
/>
```

```ts
import { Slider, SliderRange } from '@durusu/ui/slider';

readonly volume = signal(40);
readonly price = signal<SliderRange>([120, 380]);
```

Import the standalone `Slider`, or `SliderModule`.

There is one element. For each thumb it renders a native `<input type="range">`, laid over the thumb and never seen. The keyboard, screen readers and forms use it as any range input: its keys, its role, its value text and its form entry are the browser's. The slider takes the pointer itself, once, for every thumb. Give it a visible label, and name the thumbs as under [Accessibility](#accessibility).

## `<durusu-slider>`

| Input              | Type                               | Default                | Notes                                                                                                 |
| ------------------ | ---------------------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------- |
| `value`            | `number` or `SliderRange`, two-way | `min`, or `[min, max]` | `[(value)]`. Changes at every step of a drag or a key.                                                |
| `range`            | `boolean`                          | `false`                | Two thumbs, a start and an end.                                                                       |
| `min`, `max`       | `number`                           | `0`, `100`             | `min` must be less than `max`, or the slider cannot move. A value that is no number is the default.   |
| `step`             | `number`                           | `1`                    | Counted from `min`. Decimals are kept exact: 0.1 + 0.2 is 0.3. A step that never moves is `1`.        |
| `minRange`         | `number`                           | `0`                    | How far a range's end stays above its start, rounded up to a whole step, and no wider than the range. |
| `draggableRange`   | `boolean`                          | `false`                | The fill between a range's thumbs can be dragged, moving both and keeping the span.                   |
| `origin`           | `number`                           | —                      | Where a single thumb's fill starts: `0` on a -50 to 50 balance. Unset, the track's start.             |
| `marks`            | `readonly SliderMark[]`            | `[]`                   | Stops on the track, `{ value, label? }`: a thicker tick, and words under it when labelled.            |
| `showTicks`        | `boolean`                          | config → `false`       | A tick at every step: a short line across the track, a dot on the default track.                      |
| `showValue`        | `boolean`                          | config → `false`       | Shows the value label while a thumb is hovered, dragged or keyboard-focused.                          |
| `displayWith`      | `(value: number) => string`        | —                      | The value in words, for its label and for assistive technology.                                       |
| `orientation`      | `'horizontal'` or `'vertical'`     | config → `horizontal`  | Vertical runs from bottom to top.                                                                     |
| `color`            | `Color`                            | config → `primary`     | Points the fill and the thumb at a colour role.                                                       |
| `disabled`         | `boolean`                          | `false`                | No thumb moves, and none is reached by Tab. Also set by a disabled form control.                      |
| `readonly`         | `boolean`                          | `false`                | Shown, focusable and read, but moved by neither the pointer nor a key.                                |
| `errorState`       | `boolean`                          | the form's             | Forces the invalid look, and `aria-invalid`, on or off.                                               |
| `showErrors`       | `ShowErrors`                       | forms config           | When a form's errors show: `touched` by default.                                                      |
| `aria-label`       | `string`                           | —                      | A single thumb's name.                                                                                |
| `aria-labelledby`  | `string`                           | —                      | The element that names a single thumb.                                                                |
| `aria-describedby` | `string`                           | —                      | The hint and error that describe every thumb.                                                         |
| `startLabel`       | `string`                           | —                      | A range's start thumb's name: "Minimum price".                                                        |
| `endLabel`         | `string`                           | —                      | A range's end thumb's name: "Maximum price".                                                          |
| `name`             | `string`                           | —                      | The inputs' name in a native form; a range's are `<name>-start` and `<name>-end`.                     |

| Output        | Emits                                                                               |
| ------------- | ----------------------------------------------------------------------------------- |
| `valueChange` | The value at every step of a drag or a key: for a live preview.                     |
| `valueCommit` | The value once, when a drag is released or a key let go, if it changed: for saving. |

| Member                    | What it does                                   |
| ------------------------- | ---------------------------------------------- |
| `focus(thumb?, options?)` | Focuses the first thumb, or a range's `'end'`. |
| `errorState` (signal)     | Whether it shows as invalid.                   |

| Template                        | Draws                                                                          |
| ------------------------------- | ------------------------------------------------------------------------------ |
| `<ng-template sliderThumb>`     | The thumb, in place of the disc and its shadow: an emoji, a picture, anything. |
| `<ng-template sliderThumbIcon>` | An icon on the disc, in the disc's content colour.                             |

Both are given a `SliderThumbContext`: the thumb's value as `$implicit`, its `key` (`single`, `start` or `end`) and whether it is `pressed`. See [Custom thumb](#custom-thumb).

### Anatomy

- **Track**: the full range, 4px high, `radius-full`, in `surface-strong`.
- **Fill**: from the track's start, an `origin`, or between a range's thumbs, to the value, in `primary`.
- **Thumb**: the 20px handle, `primary`, with no edge, and `elevation-1`. It is the only part with a shadow. While a range's two thumbs overlap, the top one draws a 2px `surface` ring so the two stay apart.
- **Hit circle**: 8px round the thumb, unseen, which takes hover and a press.
- **Value label**: the tooltip's surface above the thumb, `surface-inverse` with `on-surface-inverse` text in `label-medium`, `radius-md`, its arrow 8px from the thumb.
- **Ticks**: 2px lines across the track at every step, with `radius-xs` corners, half the track's height long, in `outline` on the track and `on-primary` on the fill. On the default 4px track a line is as long as it is thick, so it is a dot.
- **Marks**: 4px thick lines, drawn and coloured as ticks are, with `body-small` words 12px under the track's centre line, in `on-surface-muted`, or `on-surface` once the fill reaches them.

A horizontal slider is a block 1.5rem (24px) tall, the hit area across the track; on a touch screen it overhangs to 2.75rem (44px) without taking space. A press anywhere on a thumb's hit circle takes that thumb.

The track, the fill, the ticks and the marks are one drawing over the slider's box, and each thumb another over the same box, every shape placed from the track's centre line. Nothing is laid out or snapped to the pixel grid on its own, so the thumb sits in the exact centre of the track, and the ticks on it and under the thumb at their values, at any size, zoom, pixel ratio and position on the page, and while the thumb moves. Edges are drawn as vector, crisp at every scale.

### States

| State          | Track                                        | Fill                                       | Thumb                                                                       |
| -------------- | -------------------------------------------- | ------------------------------------------ | --------------------------------------------------------------------------- |
| Rest           | `surface-strong`                             | `primary`                                  | `primary`, `elevation-1`                                                    |
| Hover          | —                                            | —                                          | `on-primary` washed in at `opacity-hover`; the value label with `showValue` |
| Dragged        | —                                            | —                                          | `on-primary` at `opacity-press`; the value label with `showValue`           |
| Keyboard focus | —                                            | —                                          | a 2px `primary` ring, 2px out; the value label with `showValue`             |
| Invalid        | `danger-container`                           | `danger`, whatever the role                | `danger`, washed in `on-danger`                                             |
| Disabled       | `on-surface` at `opacity-disabled-container` | `on-surface` at `opacity-disabled-content` | `on-surface` at `opacity-disabled-content` over `surface`, no shadow        |

A press focuses its thumb with no ring; a key turns the ring on. A modifier alone or a shortcut does not, and switching windows keeps a press's focus without a ring, so none appears on return. A read-only slider looks enabled and shows no state layer. Nothing grows: the thumb takes the same wash as any filled part.

## Values

The slider holds the value snapped to the step and kept within the bounds. A range is kept in order, its start at least `minRange` below its end. Changing `min`, `max` or `step` snaps the value again. A value given from outside is taken as it is held: `[300, 200]` becomes `[200, 300]`.

`value` is typed from what you bind it to. `[(value)]="volume"` with `signal(40)` writes back a `number`, and `signal<SliderRange>(…)` writes back a pair. Only a number or a pair is ever written back. An unset value is read as `min`, or `[min, max]` for a range.

## Pointer and keyboard

- **Press on the track:** the nearer thumb moves there, in 250ms on `easing-move`, and follows the drag. Between a range's thumbs, it is the nearer one; past one end, the thumb at that end.
- **Press on a thumb or its hit circle:** that thumb is dragged and keeps the point where it was grabbed, so it doesn't jump. A drag follows the pointer with no easing.
- **Two thumbs at one value:** the first move decides: down drags the start, up the end.
- **`draggableRange`:** a press on the fill, away from the thumbs, drags both by whole steps, and they stop at the track's ends.
- **Keys:** the arrows move one step, Page Up and Page Down ten steps, Home and End to the bounds. A range's thumbs stop at each other, `minRange` apart, so they never cross. Page Up and Page Down commit at once; the other keys are the native input's. A page key held with Ctrl, Alt or Meta is left to the browser.
- **One pointer at a time:** a second finger is ignored until the first lets go.
- **A page that scrolls under a drag:** the thumb follows the track, not where the track was. The track is measured once per press, and again only after a scroll or a resize.
- **Disabled or made read-only under a press:** the slider lets go of it at once, and commits what the press had changed.

A horizontal slider takes `touch-action: pan-y`, so a vertical swipe still scrolls the page; a vertical one takes `pan-x`. Under reduced motion a value moves at once.

## Ticks and marks

`showTicks` draws a tick at every step from `min`, up to the last step that does not pass `max`. Ticks closer than 4px would read as a dotted line, so none are drawn then. A tick turns to the fill's colour as the fill reaches it, frame by frame while the fill moves.

A tick is a short line across the track, `tick-size` thick and half the track's height long, never shorter than it is thick. On the default track that makes it a dot; a taller track, set with `slider-overrides((track-height: 16px))`, draws it as a line that grows with the track and stays in its middle, where a fixed dot would shrink to a speck. A vertical slider turns it on its side.

`marks` draws a thicker tick at each value, and words under it when it has a `label`. A thumb on a labelled mark is read by its words, "Medium" rather than "50". The words at either end line up with the slider's edges, and the slider keeps room under itself for them. A mark outside `min` to `max` is not drawn.

## Forms

The slider is a control value accessor: use `formControlName`, `[formControl]` or `ngModel`; a range's value is its pair.

```ts
readonly booking = new FormGroup({
  guests: new FormControl(2, { nonNullable: true }),
  budget: new FormControl<SliderRange>([80, 240], { nonNullable: true })
});
```

Disabling the control disables the slider. The control is marked touched when focus leaves the slider, but not when it moves between a range's thumbs; its errors show from then, by `showErrors`. A signal form's `readonly` rule makes it read-only. In a plain `<form>`, `name` sends each thumb's value just as a range input would, and a reset of the form leaves the value as it is.

## Layout

A horizontal slider is a block; a vertical one is an inline block of the `vertical-height` token (12rem); give it a `block-size` to change that. The thumbs' centres travel from half a thumb in at one end to half a thumb in at the other, so a thumb at either end stays within the slider. Right to left, a horizontal slider runs from the right, its drawing mirrored, and the native input turns its arrow keys with it. A vertical slider is upright in either direction of text, and its value label sits beside the thumb, toward the end of the line.

The slider keeps room below itself for marks' words. The value label shows only while a thumb is hovered, dragged or keyboard-focused, over what is round the slider, as a tooltip does. A hover that turns into a drag keeps it through the drag, wherever the pointer goes; a dragged range fill shows both thumbs' labels. While a thumb is hovered, pressed or focused, the slider rises to `z-index: 1`, so that its label and halo show over a slider beside it, and stay under an app bar above that.

## In a field

Put the slider in a [`<durusu-field>`](../field/FIELD.md) to give it a visible label, hints and errors. It connects to the field by itself: a single thumb is named by the field's label, and a range becomes a group that the label names, each thumb keeping its `startLabel` or `endLabel`. Every thumb is described by the field's hints or errors. Its own `aria-labelledby` and `aria-describedby` come first.

```html
<durusu-field>
    <label fieldLabel>Volume</label>
    <durusu-slider formControlName="volume" />
    <durusu-hint>Applies to every speaker.</durusu-hint>
</durusu-field>
```

## Accessibility

- Every thumb is a real `<input type="range">`: assistive technology reads each one as a slider with its own value, bounds and name. The host has no role or name of its own; the slider moves `aria-label`, `aria-labelledby` and `aria-describedby` to the thumbs.
- `displayWith` sets `aria-valuetext`, so a number that needs a unit is read with it. A thumb on a labelled mark is read by the mark's words.
- `readonly` sets `aria-readonly` and keeps the thumb focusable; `disabled` disables the inputs. An invalid slider sets `aria-invalid` on each thumb.
- A vertical thumb has `aria-orientation="vertical"`.
- The drawings, the marks' words and the value label are `aria-hidden`: the inputs say it all.
- In forced colours, the track is `GrayText`, the fill and the thumb `Highlight` with a `Canvas` edge, the ticks `Canvas` on the track and `HighlightText` on the fill, the focus ring `CanvasText`; the value label is outlined.

## Configuration

```ts
providers: [provideSliderConfig({ showValue: true, showTicks: true })]
```

The config sets `orientation`, `showValue`, `showTicks` and `color` for every slider below it. Nested providers merge over the ones above them, and a slider's own inputs win over both.

## Development messages

In development the slider:

- warns when `min` is not less than `max`, when `step` is not more than 0, and when `minRange` is wider than the whole range. It still renders: with no range the thumb holds `min`, a step that never moves is `1`, and too wide a `minRange` is the whole range;
- warns when a thumb has no name. Bind `[aria-label]` or set a plain `aria-label`, not `[attr.aria-label]`: an attribute set on the host is removed, so it never reaches the thumb;
- warns of marks outside `min` to `max`, which are not drawn.

## Custom thumb

```html
<durusu-slider aria-label="Mood" [(value)]="mood">
    <ng-template sliderThumb let-value>{{ value < 50 ? '🙁' : '😀' }}</ng-template>
</durusu-slider>

<durusu-slider aria-label="Brightness" [(value)]="brightness">
    <ng-template sliderThumbIcon><durusu-icon name="sparkles" aria-hidden="true" /></ng-template>
</durusu-slider>
```

`sliderThumb` replaces the disc and its shadow. The template is drawn once per thumb, centred on the thumb's place in a box `thumb-size` square, with a font size of `thumb-size`, so an emoji is as tall as the thumb. An emoji or a text written straight into the template is centred by what is drawn, whatever the font, and an element by its box, also when it is larger than the thumb. A range tells its thumbs apart by `let-key="key"`. `sliderThumbIcon` keeps the disc and draws on it, in `thumb-icon-color` at `thumb-icon-size`, three fifths of the thumb unless set. When both are given, `sliderThumb` wins.

The thumb's drawing is hidden from assistive technology, which reads the thumb's input. The hit circle, the focus ring and the value label stay as they are, and follow `thumb-size`. A disabled slider fades the page's thumb to `disabled-thumb-opacity`.

## Gradients

```scss
.heat {
    @include durusu.slider-overrides(
        (
            fill-image: linear-gradient(to right, #22c55e, #eab308, #ef4444)
        )
    );
}
```

`track-image` and `fill-image` paint any CSS image over `track-color` and `fill-color`. Each spans the whole track, so the fill uncovers its gradient as it grows rather than squeezing it. For a track that is all gradient, set `track-image` and a `fill-color` of `transparent`. A vertical slider's gradient runs `to top`. Right to left the image mirrors with the track, so `to right` still runs from the track's start.

A disabled or invalid slider drops the image for the state's colour, as does forced colours.

## Custom track

```html
<durusu-slider aria-label="Position" [(value)]="position">
    <ng-template sliderTrack let-track>
        @for (bar of bars; track bar.at) {
            <span class="bar" [class.on]="bar.at <= track.end"></span>
        }
    </ng-template>
</durusu-slider>
```

`<ng-template sliderTrack>` draws the whole track, in place of the track and its fill. As
`$implicit` it is given:

| Field      | Is                                                          |
| ---------- | ----------------------------------------------------------- |
| `start`    | Where the fill starts, from 0 to 100.                       |
| `end`      | Where it ends, from 0 to 100.                               |
| `vertical` | Whether the slider stands upright, filling from the bottom. |
| `disabled` | Whether it is disabled.                                     |
| `invalid`  | Whether it shows as invalid.                                |

`--duc-slider-fill-start` and `--duc-slider-fill-end` hold the same places as percentages, and follow the thumb through a drag and a transition. Use them for lengths, places and gradient stops, and the numbers for parts that turn on one by one.

The template's box takes the fill's colour, so a drawing in `currentColor` follows the component's states and forced colours. A drawing in colours of its own handles them itself. The drawing is hidden from assistive technology, which reads the component.

The box is as long as the thumbs' centres travel, so 0 and 100 are under a thumb at either end, and its drawing is centred across the track, and never makes the box longer. Place a mark with `inset-inline-start` along a horizontal slider and `inset-block-end` up a vertical one, and take half its own length off with a negative margin to centre it under the thumb. The thumbs, the ticks, the marks, the keys and the drag stay the slider's. A `draggableRange` is still dragged by the strip between its thumbs.

For a gradient alone, the image tokens above are simpler: they keep the cut, the states and right to left.

## Theming

```scss
@use '@durusu/ui' as durusu;

.brand-slider {
    @include durusu.slider-overrides(
        (
            track-height: 6px,
            thumb-border-radius: durusu.token(radius-md),
            mark-label-text-color: durusu.token(on-surface)
        )
    );
}
```

`color` recolours the role tokens from that role's family. The overrides mixin sets any token, and a name it doesn't know fails the build. Without Sass, set `--duc-slider-<token>` on any element.

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

The colour role tokens are the ones `color` swaps. The thumb's corner is never more than a disc, and the hit circle and the focus ring follow its shape, so a `radius-md` thumb gets rounded-square ones. Any `track-height` and `thumb-size` keep the thumb centred on the track.

Each token is a `--duc-slider-*` property. All styles sit in `@layer durusu.components`, so unlayered app CSS wins without `!important`.

Stable classes:

- On the host: `duc-slider`, with `--horizontal`, `--vertical`, `--range`, `--from-edge`, `--ticks`, `--marked`, `--show-value`, `--dragging`, `--fill-pressed`, `--draggable-range`, `--disabled`, `--readonly`, `--invalid` and `--<role>`.
- On the host too: `--custom-thumb`, while the page draws the thumb.
- Parts: `__rail`, `__drawing` with `__track`, `__fill` (each holding a `__paint`), `__tick` and `__mark`; `__mark-label`, with `--first` and `--last`. `__custom-track`, in place of the paint, while the page draws the track.
- A thumb: `__thumb`, with `--single`, `--start`, `--end`, `--pressed`, `--hovered`, `--focus-visible`, `--raised` and `--overlap`. Its parts are `__shadow`, `__thumb-drawing` with `__knob` and `__focus-ring`, `__thumb-content` (with `__thumb-icon` for an icon), `__value-label`, `__handle` and `__input`.

## Files

| File                  | What it holds                                                      |
| --------------------- | ------------------------------------------------------------------ |
| `slider.ts`           | `Slider`                                                           |
| `slider.html`         | The drawings, the marks' words and the thumbs                      |
| `slider.scss`         | The styles, in `@layer durusu.components`                          |
| `_slider-tokens.scss` | `all-tokens()`, from the design's spec                             |
| `_slider-theme.scss`  | `overrides()`, forwarded as `slider-overrides()`                   |
| `slider-slots.ts`     | `SliderThumb`, `SliderThumbIcon`, `SliderTrack` and their contexts |
| `slider-types.ts`     | Values, ranges, marks, thumb keys, formatters                      |
| `slider-utils.ts`     | The value arithmetic: snapping, bounds, fractions                  |
| `slider-config.ts`    | `provideSliderConfig()`                                            |
| `slider-errors.ts`    | Development messages                                               |
| `slider-module.ts`    | `SliderModule`                                                     |
