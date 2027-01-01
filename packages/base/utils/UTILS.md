# Durusu Base — Utils

Small building blocks the rest of the base and the components are built on: `Listeners` for events, `ManagedTimeout` for timers, `normalizeClasses` for class bindings, the number helpers, `devWarning()` and `StylesRegistry`. Each does one job that would otherwise be written by hand, slightly differently, in every place that needs it.

```ts
import { clamp, devWarning, Listeners, ManagedTimeout, normalizeClasses } from '@durusu/base/utils';
```

## Numbers

| Function                            | Does                                                                                              |
| ----------------------------------- | ------------------------------------------------------------------------------------------------- |
| `clamp(value, min, max)`            | Holds a number between a least and a greatest value.                                              |
| `devicePixelOffset(position, dpr)`  | Gets the offset that moves a position onto a whole device pixel.                                  |
| `cssTime(duration)`                 | Gets a duration as a CSS time of at least 1ms; a number is in milliseconds.                       |
| `fractionOf(value, min, max)`       | Where a number sits between two ends, from 0 to 1. An empty range gives 0.                        |
| `snapToStep(value, min, max, step)` | The value on the step grid nearest `value`, held within the range, as a native range input snaps. |
| `roundTo(value, places)`            | Rounds to some decimal places, so that 0.1 + 0.2 gives 0.3.                                       |
| `decimalPlaces(value)`              | The decimal places a number is written with, counting exponents.                                  |

## Matching text

`fold(text)` gives text to match by: lower case in every locale and without accents, so that "sao" finds "São Paulo". Each unit of the composed text stays one unit, so a match's place in the folded text is its place in the text.

## Development warnings

`devWarning(message, ...details)` warns in development only. A message without a prefix of its own in square brackets is prefixed `[durusu]`. Every warning in the base and the components goes through it.

## Animation frames

`requestFrame(view, callback)` asks a window for an animation frame and returns its id, or 0 when there is no window or it has no frames, as when rendering on the server. `cancelFrame(view, frame)` cancels one and ignores 0. Pass the element's own window, `element.ownerDocument.defaultView`, rather than reaching for the global.

## Reading tokens

`resolveStyle(element, property, value)` works a CSS value out where the element is, through one of its own properties that takes that kind of value, and gives the computed value. A script passes a token as the component's stylesheet writes it, its `var()` with the default, and gets the override, the default, a `calc()` or a capped `min()` worked out, with no private custom property to copy it into:

```ts
const sweep = parseFloat(
    resolveStyle(dial, 'flex-grow', 'var(--duc-radial-slider-sweep, 270)')
);
```

Pick a property that takes the kind of value and starts nothing by itself: `transition-delay` for a time, `transition-timing-function` for an easing, `flex-grow` for a number of zero or more, `padding-top` for a length. The element's own inline value of that property is put back. It gives `''` where there is no style to read, or the property refuses the value outright. `resolveTime` and `resolveEasing` in `@durusu/base/motion` read times and easings with it.

## Styles registry

`StylesRegistry` adds a stylesheet to the page the first time a directive or a service needs it, once per application. See [STYLES_REGISTRY.md](./STYLES_REGISTRY.md).

## Listeners

`Listeners<T>` is a set of callbacks, each called with every value the set emits. It is how the base's classes publish events: an overlay's backdrop clicks, a viewport's rendered range, a panel's position changes.

The base does not depend on RxJS, so a plain class that needs to publish an event cannot reach for a `Subject`. `Listeners` covers what those events need, and nothing more.

### Publishing an event

A class creates one `Listeners` per event, as a public field, and emits into it:

```ts
export class ItemWindow {
  /** Emits when the range of rendered items changes. */
  readonly renderedRangeChanges = new Listeners<ListRange>();

  private _setRange(range: ListRange): void {
    this._range = range;
    this.renderedRangeChanges.emit(range);
  }
}
```

### Listening

`listen()` registers a callback and returns a function that removes it. Keep the function, and call it when the listener is done:

```ts
const stop = panelRef.positionChanges.listen(position => {
  this._placement.set(position.placement);
});
inject(DestroyRef).onDestroy(stop);
```

`once()` registers a callback for the next emission only, and returns a function that removes it before it is called.

`subscribe()` registers a callback and returns an object with an `unsubscribe()` method. It lets a `Listeners` stand in where a consumer expects an observable's `subscribe`, such as code written against RxJS.

### How emission behaves

- Callbacks are called in the order they were registered.
- Callbacks are kept by function identity. Registering the same function twice registers it once, and the first removal removes it.
- A callback registered during an emission is first called on the next one.
- A callback removed during an emission, by itself or by an earlier callback, is not called. One that removes itself does not stop the others.
- Callbacks are not isolated from each other. A callback that throws stops the emission, the error reaches the code that called `emit()`, and the callback stays registered.

`hasListeners` says whether any callbacks are registered, so a class can skip work no one is listening for. `clear()` removes every callback, as an owner does when it is destroyed. The set can still be used afterwards.

### Listeners or an output

A component or directive publishes its events to templates with `output()`. `Listeners` is for the classes that are not components: refs, strategies and services, whose events are read by code rather than bound in a template. A
component built on such a class can forward its events to an `output()`.

## ManagedTimeout

`ManagedTimeout` is a timeout with at most one callback pending. Scheduling a callback cancels the one already pending, so a burst of calls runs the last callback once, after the delay.

It replaces the pattern of a field holding a timer ID, a `clearTimeout()` before each `setTimeout()`, and another `clearTimeout()` on destroy. Each step of that pattern is easy to miss, and a missed one leaves a timer that fires
after its owner has gone.

### Debouncing

```ts
export class SizeWatcher {
  private readonly _resizeTimer = new ManagedTimeout(inject(DestroyRef));

  private _onResize(): void {
    this._resizeTimer.schedule(() => this.checkViewportSize(), RESIZE_DEBOUNCE_TIME);
  }
}
```

### A fallback for an event that may not come

A transition's `transitionend` does not fire if the transition is cancelled, or if there is no transition to run, as when animations are turned off. For a transition, use `TransitionEndWatcher` from `@durusu/base/motion`, which pairs the event with a `ManagedTimeout`. For any other event, schedule the fallback yourself and cancel it when the event arrives:

```ts
this._fallback.schedule(this.finish, LOAD_FALLBACK_DURATION);
image.addEventListener('load', () => {
  this._fallback.cancel();
  this.finish();
});
```

### Cleanup

Pass a `DestroyRef` to the constructor, and the pending callback is cancelled when its owner is destroyed. A class with no `DestroyRef`, such as a ref created outside an injection context, calls `cancel()` from its own `dispose()`
instead.

### How scheduling behaves

- `schedule(callback, delay)` takes the delay in milliseconds, and defaults to 0.
- `pending` is `true` from `schedule()` until the callback runs or is cancelled. It is already `false` inside the callback.
- A callback can schedule another, from inside itself, as a repeating timer would.
- `cancel()` does nothing when no callback is pending, so it is safe to call from any teardown.
- Each `ManagedTimeout` is independent of every other: cancelling one never affects another.

Note that nothing stops a callback scheduled after the `DestroyRef` has fired. It runs, with nothing left to cancel it, so don't schedule from code that can run after destruction.

## normalizeClasses

`normalizeClasses()` turns a class binding into a list of class names. An overlay's `panelClass` and `backdropClass` options, like a `class` input, may be a space-separated string or an array of them. The code that applies them
wants a plain list:

```ts
const classes = normalizeClasses(config.panelClass);
pane.classList.add(...classes);
```

| Input                                    | Result                                      |
| ---------------------------------------- | ------------------------------------------- |
| `'duc-panel'`                            | `['duc-panel']`                             |
| `'duc-panel  duc-elevated'`              | `['duc-panel', 'duc-elevated']`             |
| `['duc-panel duc-elevated', 'duc-open']` | `['duc-panel', 'duc-elevated', 'duc-open']` |
| `''`, `[]`, `null`, `undefined`          | `[]`                                        |

It splits on any whitespace, including tabs and newlines, and drops empty names. That matters because `classList.add()` throws an `InvalidCharacterError` on an empty name or one that contains whitespace, so `classList.add('')`, or a
stray double space, would otherwise throw.

It keeps duplicates and order, and returns a new array without changing the one it was given.

## Input transforms

```ts
import { coalescedSignal, cssLengthAttribute, optionalBooleanAttribute } from '@durusu/base/utils';
```

| Export                                                                                                                                                                                                    | Does                                                                                                                                                                                                                                                                                                                                                                          |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `optionalBooleanAttribute`, `optionalNumberAttribute`, `optionalIntegerAttribute`, `nonNegativeNumberAttribute`, `percentAttribute`, `optionalStringAttribute`, `durationAttribute`, `cssLengthAttribute` | Input transforms that keep an unset or blank value unset, so a config can supply it, and drop a value of any other type without throwing. A value they drop is warned of in development, except by `optionalNumberAttribute`, which the transforms built on it warn for. `cssLengthAttribute` takes every CSS length unit, `calc()`, `min()`, `max()`, `clamp()` and `var()`. |
| `valueOr(fallback)`, `textOr(fallback)`, `finiteNumberOr(fallback)`                                                                                                                                       | Make the transform of an input with a default, which an unset value gives back, as from `users$ \| async` before the users arrive. `textOr` also takes blank text as unset, for a generated ID, and `finiteNumberOr` any value that is not a finite number. The lint rule `durusu/unset-input-falls-back` asks for one on every input with a default.                         |
| `oneOfAttribute(allowed, value, input)`                                                                                                                                                                   | Transforms an input value to one of a set of allowed words, trimmed. Blank text is unset, and any other value is dropped with a warning that names the input.                                                                                                                                                                                                                 |
| `parseRatio`                                                                                                                                                                                              | Reads a width to height ratio, a number or text such as `'4:3'` or `'16 / 9'`, as a CSS ratio, or `null` when it can't.                                                                                                                                                                                                                                                       |
| `drawnScale(element, vertical, rect?)`                                                                                                                                                                    | How many screen pixels one of an element's own pixels takes along an axis, which isn't 1 under a scaled ancestor. Divide by it to turn a drawn length into a CSS one.                                                                                                                                                                                                         |
| `coalescedSignal()`                                                                                                                                                                                       | The first set source, as an input over its config, or a default.                                                                                                                                                                                                                                                                                                              |
| `dataContext(data)`                                                                                                                                                                                       | The context a template gets for some data: the data as `$implicit`, and each of its own keys by name.                                                                                                                                                                                                                                                                         |
