# Durusu Base — Progress

`@durusu/base/progress` is the entry point for showing how far a task has got, or that it is running: what every progress indicator shares, with no drawing. The progress bar and the circular progress each draw over it, one along a track and one round a ring, so neither depends on the other.

It is for building a progress indicator. Apps use the indicators themselves.

```ts
import { ProgressBase, ProgressIndicator } from '@durusu/base/progress';
```

| Export                 | Is                                                                                              |
| ---------------------- | ----------------------------------------------------------------------------------------------- |
| `ProgressBase`         | `@docs-private`. The value, the mode, what is said to assistive technology, and `animationEnd`. |
| `ProgressMode`         | `'determinate' \| 'indeterminate'`.                                                             |
| `ProgressAnimationEnd` | `animationEnd`'s event: `{ value }`.                                                            |
| `ProgressDefaults`     | What every progress package's config holds: `valueText`.                                        |
| `ProgressIndicator`    | The part that moves to a value: its class, and the CSS property its transition runs on.         |

## `ProgressBase`

An indicator extends it, sets `_config` and `_indicator`, and returns its own `_unnamedWarning()`.

| Input             | Default      |                                                                                          |
| ----------------- | ------------ | ---------------------------------------------------------------------------------------- |
| `value`           | —            | From 0 to 100, clamped. A string is read as a number. Unset or no number, indeterminate. |
| `mode`            | from `value` | Overrides the value's mode. One it does not know is dropped.                             |
| `valueText`       | —            | Spoken in place of the percentage, in either mode. Blank text is unset.                  |
| `aria-label`      | —            | Held for the indicator to place.                                                         |
| `aria-labelledby` | —            | Held for the indicator to place.                                                         |

| Output         |                                                       |
| -------------- | ----------------------------------------------------- |
| `animationEnd` | The determinate indicator has settled on a new value. |

It sets `role="progressbar"`, `aria-valuenow` while determinate, and `aria-valuetext`: the input, else the config's `valueText` for a determinate value. Empty text is never written, since it would be spoken in place of the percentage. `aria-valuemin` and `aria-valuemax` are left to ARIA's defaults, 0 and 100.

| Member             | Is                                                                          |
| ------------------ | --------------------------------------------------------------------------- |
| `_mode()`          | The mode drawn: the one set, or the value's.                                |
| `_indeterminate()` | Whether that mode is indeterminate.                                         |
| `_value()`         | The value the indicator moves to, `0` when unset. Held while indeterminate. |
| `_valueText()`     | The value text in use, or `undefined`.                                      |
| `_moving()`        | Whether the determinate indicator is on its way to a new value.             |
| `_onTransition()`  | The host's listener for the indicator's transition events.                  |

In development it warns of an indicator with no `aria-label` and no `aria-labelledby` attribute once it has rendered, unless it is `aria-hidden="true"`.

## A move

A move starts when a determinate indicator's value changes, or when it leaves indeterminate. It ends when the transition of the `_indicator` part ends, and `animationEnd` then reports the value. A value that changes on the way does not report the one before: the newer transition takes over, and the last value is reported once.

A move does not need a transition. With animations off, a zero duration, or an indicator that is not rendered, none runs, so none would end. The base waits two frames for `transitionrun`, one for the browser to restyle and one for it to send the event, and ends the move itself when none came. The same wait follows a transition that is cut short, as when the indicator is hidden midway. Where there are no frames, as on the server, a move ends at once.

Turning indeterminate drops a move, with nothing reported. Nothing is reported for the first value either, or for a value set again.

`_moving()` lets an indicator draw differently at rest. The circular progress hides its arc at rest on 0 and closes its ring at rest on 100, and draws the arc as it travels there.
