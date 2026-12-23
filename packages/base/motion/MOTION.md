# Durusu Base — Motion

`@durusu/base/motion` is the one place the page's motion is decided and read. Components ask it
whether to animate, and wait on it for a transition to end.

```ts
import { MotionService, provideMotionConfig, TransitionEndWatcher } from '@durusu/base/motion';
```

## The motion state

`MotionService` resolves one state for the page:

| State      | When                                                                               |
| ---------- | ---------------------------------------------------------------------------------- |
| `enabled`  | Nothing turns motion down.                                                         |
| `reduced`  | The user prefers reduced motion. It follows the preference as it changes.          |
| `disabled` | `provideMotionConfig({ animationsDisabled: true })`, or Angular's noop animations. |

It writes the state on the root element as `data-durusu-motion`, before the first render when
`provideMotionConfig()` is in the application's providers. The theme reads that attribute to cap
every duration, so stylesheets need no media query of their own.

For a rule that must change while motion is turned down, such as a slide that becomes a fade, use
the Sass mixins. Each applies its content to the current selector:

```scss
@use '@durusu/base' as base;

.my-panel {
    @include base.motion-reduced {
        transition: none;
    }
}
```

| Mixin                             | Applies while                                                                                                    |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `motion-reduced($disabled: true)` | Motion is reduced, or off unless `$disabled` is false. Before the page is marked, it follows the user's setting. |
| `motion-disabled()`               | Motion is off.                                                                                                   |

| Member                      | What it is                                                            |
| --------------------------- | --------------------------------------------------------------------- |
| `state`                     | Signal of the state.                                                  |
| `animate`                   | Signal of whether motion runs at its full length.                     |
| `disabled`                  | Signal of whether motion is off, so each phase ends at once.          |
| `scrollBehavior(requested)` | The requested scroll behaviour at full motion, `'instant'` otherwise. |

```ts
private readonly _motion = inject(MotionService);

scrollToTop(): void {
  this._list.scrollTo({ top: 0, behavior: this._motion.scrollBehavior() });
}
```

## Times

| Function                                   | What it does                                                               |
| ------------------------------------------ | -------------------------------------------------------------------------- |
| `parseCssTime(value, fallback?)`           | Converts `'0.2s'` or `'150ms'` to milliseconds, or gives the fallback.     |
| `resolveTime(element, value, fallback?)`   | Works a CSS time out against an element, such as a token's `var()`, in ms. |
| `resolveEasing(element, value, fallback?)` | Works a CSS easing out against an element, such as a token's `var()`.      |

A script reads a token where the stylesheet would: it passes the token's `var()` with its default, as the component's stylesheet writes it, and the browser works out the override, the default, a `calc()` or a capped `min()`. Nothing is copied into a private custom property for it to read. The value goes through one of the element's own properties (`transition-delay`, or
`transition-timing-function`), whose inline value is put back.

## Transitions

These read an element's CSS transition and wait for it to end.

| Member                      | What it is                                                                                                                                                                                                                                                                      |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TransitionPhase`           | `'closed'`, `'opening'`, `'open'` or `'closing'`: the phases of anything that opens and closes with a transition. `opening` and `closing` are while the transition runs; `open` and `closed` are at rest. The overlay's animation controller and `DisclosureState` both use it. |
| `sampleTransition(element)` | The property whose transition ends last, and the time until it does, delays included. `0` means nothing animates, `null` that the style could not be read.                                                                                                                      |
| `TransitionEndWatcher`      | Calls back once when an element's transition ends: on its own `transitionend` of the property watched, or by a fallback timer after the sampled time and `TRANSITION_END_GRACE`.                                                                                                |

```ts
private readonly _fadeOut = new TransitionEndWatcher(inject(DestroyRef));

close(): void {
  this.element.classList.remove('visible');
  this._fadeOut.watch(this.element, () => this.element.remove());
}
```

- `watch(element, done, options)` cancels the wait already running. It calls `done` at once, and returns `false`, when there is no element or nothing animates.
- Events that bubble from the element's children never end the wait. Neither does another property's, so a short `opacity` fade does not cut a longer `transform` short.
- `property` names the property to wait for. Without it, the watcher waits for the one that ends last, or for any when that cannot be told, as with `all`.
- `sample` passes a sample taken earlier, such as from the resting state before a class change.
- `followRun` times the fallback again from the transition that starts during the wait. Use it with a `sample` from before a class change, whose state may have a shorter transition than the one that runs.
- `fallback` is the wait when the style cannot be read (default `TRANSITION_END_FALLBACK`, 400 ms). `minimum` is the least wait otherwise.
- Pass a `DestroyRef`, or call `cancel()` from your own teardown.
