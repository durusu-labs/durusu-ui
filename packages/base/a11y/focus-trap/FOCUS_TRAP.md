# Durusu Base — Focus trap

A `FocusTrap`, from `@durusu/base/a11y`, keeps Tab inside an element. Tab from the last element it can
reach goes back to the first, and Shift+Tab from the first goes to the last.
Dialogs, drawers and popovers use it, so that a keyboard user moving through
their content doesn't fall out of it into the page behind.

```ts
import { FocusTrap, FocusTrapFactory } from '@durusu/base/a11y';
```

## Trapping focus

Create a trap with `FocusTrapFactory`, and destroy it when the element goes:

```ts
export class ModalContainer {
  constructor() {
    const trap = inject(FocusTrapFactory).create(this._host);
    inject(DestroyRef).onDestroy(() => trap.destroy());
  }
}
```

A component that opens and closes a panel creates a trap when the panel opens
and destroys it when it closes. The popover does this when it has a backdrop.

`destroy()` removes the trap's listener and can be called more than once.

## How it wraps

The trap listens for Tab on the trapped element, so it acts only while focus
is inside. On each press it asks the interactivity checker what Tab can reach,
so content added after the trap was created counts.

- **Tab on the last element** moves focus to the first.
- **Shift+Tab on the first element** moves focus to the last. So does
  Shift+Tab on the trapped element itself, which a dialog often focuses when it
  opens.
- **Anywhere in between,** Tab is left to the browser, which moves focus in
  the usual order.
- **With nothing inside that Tab can reach,** Tab is stopped, and focus stays
  where it is.

A Tab that something else has already handled, by calling `preventDefault()`,
is left alone.

What counts as reachable is the interactivity checker's answer: disabled,
hidden and `tabindex="-1"` elements are passed over, so the trap wraps at the
last element a user can actually reach. See `INTERACTIVITY_CHECKER.md`.

## Only the edges

The trap handles Tab at the first and last elements, and nothing else. It
doesn't stop focus from reaching the page behind by other means, such as a
click or a screen reader's own navigation.

That is the overlay's job. A modal panel makes the rest of the page `inert`,
which takes it out of the tab order, out of reach of the pointer, and out of
the accessibility tree. The trap then only has to stop Tab from leaving
through either end of the panel.

## Initial focus

`focusInitialElementWhenReady()` moves focus to the first element Tab can
reach inside the trap, once Angular has rendered:

```ts
const focused = await trap.focusInitialElementWhenReady({ preventScroll: true });
if (!focused) host.focus();
```

It waits for rendering, rather than a microtask, because content behind an
`@if` that turned on in the same change is not in the DOM until Angular has
checked the view. The focus options, such as `preventScroll`, are passed on to
`focus()`.

The promise resolves with whether an element took focus. It is `false` when
nothing inside can take focus, or when the trap was destroyed before rendering,
so the caller can focus something else, such as the panel itself.
