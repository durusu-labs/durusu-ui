# Durusu Base — Slider

`@durusu/base/slider` is the entry point for picking a number from a range by dragging: what every slider shares, with no drawing. The slider and the radial slider each draw over it and read the pointer their own way, one along a track and one round a dial, so neither depends on the other.

It is for building a slider. Apps use the sliders themselves.

```ts
import { SliderBase, SliderPress } from '@durusu/base/slider';
```

| Export                                  | Is                                                                                                                                   |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `SliderBase<T>`                         | `@docs-private`. The inputs, the form state and the key and press rules every slider shares. `T` is its value: a number, or a range. |
| `SliderPress<T>`                        | One pointer's press: capture, release, and the layout measured for it, kept until the page scrolls or resizes.                       |
| `keyedSliderValue()`, `isKeyboardUse()` | The value a key moves to, and whether a key press is keyboard use.                                                                   |
| `SLIDER_PAGE_STEPS`                     | The steps Page Up and Page Down move: `10`.                                                                                          |
| `[durusuCentredGlyph]`                  | Centres an emoji or a short text, such as a custom thumb, by what is drawn.                                                          |
| `WheelStepper`                          | Turns wheel events into whole steps.                                                                                                 |

Snapping a value to its step is `snapToStep()`, and where it sits along the range is `fractionOf()`, both in `@durusu/base/utils`.

## `SliderBase`

A slider extends it, sets `_selector` for its warnings, and declares its `value` model, its `_press` and `writeValue()`.

| Input                                               | Default    |                                                                                                |
| --------------------------------------------------- | ---------- | ---------------------------------------------------------------------------------------------- |
| `min`, `max`                                        | `0`, `100` | A value that is no number is the default. With `max` at or below `min` the slider cannot move. |
| `step`                                              | `1`        | A step that never moves is `1`, read as `_step()`.                                             |
| `origin`                                            | —          | Where the fill starts.                                                                         |
| `disabled`, `readonly`                              | `false`    | Merged with the form's, as `_disabled()`, `_readonly()` and `_interactive()`.                  |
| `errorState`, `showErrors`                          | the form's | Merged with the form's, read back as the `errorState` signal.                                  |
| `aria-label`, `aria-labelledby`, `aria-describedby` | —          | Held for the slider to place on the element that is read.                                      |

It also declares the `valueCommit` output, and is the control value accessor but for `writeValue()`.

| Member                    | Does                                                                                    |
| ------------------------- | --------------------------------------------------------------------------------------- |
| `_snap(value)`            | The value on the step grid nearest a number, within the range.                          |
| `_noteKey(event)`         | Clears `_pointerFocus`, which hides the focus ring after a press, once a key is used.   |
| `_cancelPress()`          | Abstract. Ends a press under way. Called when the slider is disabled or made read-only. |
| `_onChange`, `_onTouched` | The form's callbacks.                                                                   |

In development it warns of a `min` not less than `max` and of a step that never moves. When the slider is destroyed under a press, the press ends and nothing is emitted.

## `SliderPress`

```ts
protected readonly _press = new SliderPress(() => this._track().getBoundingClientRect());

protected _onPointerDown(event: PointerEvent): void {
    if (!this._press.start(event)) return;
    const rect = this._press.measured();
    // ...
}
```

| Member            | Does                                                                                                                                                           |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `start(event)`    | Starts a press with the main button and captures the pointer on the element whose listener runs. `false` for another button, or while another pointer presses. |
| `owns(event)`     | Whether an event is from the pressing pointer.                                                                                                                 |
| `measured()`      | What the measuring function read, kept for the press and read again only after a scroll of any ancestor or a resize.                                           |
| `move()`, `moved` | Notes, and tells, that the pointer moved since the press.                                                                                                      |
| `end()`           | Ends the press, releases the pointer and stops listening to the page. Safe with no press under way.                                                            |
| `active`          | Whether a press is under way.                                                                                                                                  |

A drag so reads the layout once, not at every move, and still follows a slider that scrolls under the pointer.

## Keys

`keyedSliderValue(event, value, min, max, step)` gives the value an arrow, Page Up, Page Down, Home or End moves to, not yet snapped, and `null` for any other key and for a key held with Ctrl, Alt or Meta, which stays the browser's. `isKeyboardUse(event)` is `false` for a modifier alone and for such a shortcut, so neither brings back the focus ring a press hid.

## Wheel

`new WheelStepper().steps(event)` gives the steps a wheel event makes: positive up or to the right. A notch of a mouse wheel is one step, as is the first event after a pause of 150ms, however small. After that a trackpad's stream of small events adds up to a step per 100 pixels, rather than a step each. Lines and pages are read as pixels.

## Files

| File               | What it holds                             |
| ------------------ | ----------------------------------------- |
| `slider-base.ts`   | `SliderBase`                              |
| `slider-press.ts`  | `SliderPress`                             |
| `slider-keys.ts`   | The key functions and `SLIDER_PAGE_STEPS` |
| `wheel-stepper.ts` | `WheelStepper`                            |

## `[durusuCentredGlyph]`

```html
<span class="thumb" durusuCentredGlyph>🌙</span>
```

A font sets each glyph a little off the middle of its line, and each font by its own measure. The directive measures the glyph and moves the element by the difference, again when the text, the size or the font changes. The element centres its line, with a `line-height` of 1 and no letter spacing. An element inside it, such as an icon or a picture, has no such offset and is left alone.
