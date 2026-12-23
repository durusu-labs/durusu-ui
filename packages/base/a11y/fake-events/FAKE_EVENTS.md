# Durusu Base — Fake events

A screen reader presses a control for its user by sending pointer events of its own. No mouse moved and no finger touched the screen, but the page receives a `mousedown` all the same. Fake event detection, part of `@durusu/base/a11y`, tells those events from real ones.

```ts
import { isFakeMousedownFromScreenReader } from '@durusu/base/a11y';
```

## Why it matters

Some behaviour belongs to a real pointer only:

- An effect drawn from the point of a press, such as a ripple, has no point to start from.
- A drag must not begin, since nothing will move and nothing will release.
- Focus that follows such a press came from assistive technology, so it should show its ring as
  keyboard focus does, not hide it as a mouse click would.

## Using it

Call `isFakeMousedownFromScreenReader(event)` in a `mousedown` listener, and leave the pointer-only work out when it answers `true`:

```ts
host.addEventListener('mousedown', event => {
  if (isFakeMousedownFromScreenReader(event)) return;
  this._startPress(event.clientX, event.clientY);
});
```

The control is still activated: the `click` that follows arrives as usual, so keep what the
control does in its `click` handler.

## How it decides

A `mousedown` counts as fake in either of two cases:

| Case                                             | Why                                                                     |
| ------------------------------------------------ | ----------------------------------------------------------------------- |
| `buttons` is 0                                   | A real press always holds a button down.                                |
| `detail` is 0, and `offsetX` and `offsetY` are 0 | Some screen readers set a button, but send no click count and no point. |

The check reads the event alone, so it is the same in every browser and on the server.

## What it cannot tell

- A real press at the exact top left corner of an element, sent with no click count, would read as fake. Browsers always count a real press, so this does not happen in practice.
- An event built in a test with no `buttons` reads as fake. The mouse events of
  `@durusu/base/testing` set `buttons` for the button held, so they read as real.
- It covers `mousedown` only. A screen reader's `click` is a click like any other, and needs no special handling.
