# Durusu Base — Focus

The focus functions of `@durusu/base/a11y` move focus for the user and tell where it is. A menu uses them to focus its first item, a panel to give focus back to its trigger, and any component to show the focus ring when focus arrives by code.

They do not track how focus arrived. The browser already knows, and shows it through `:focus-visible`, so a component reads that instead.

```ts
import { focusVia, focusWithIndicator, isFocusLeaving, isFocusStranded, moveFocus, trackLostFocus } from '@durusu/base/a11y';
```

## How focus arrived

Read `element.matches(':focus-visible')` in a `focusin` handler. It is true when the keyboard moved focus, and false for a click. A tooltip opens on keyboard focus this way, and stays closed for a click:

```ts
host.addEventListener('focusin', event => {
  if ((event.target as Element).matches(':focus-visible')) this.show(0);
});
```

## Moving focus

- **`focusVia(element, origin, options?)`** focuses an element, and shows its focus ring when the origin is the keyboard. A menu uses it to focus an item with the origin of the key or click that opened it.
- **`focusWithIndicator(element, options?)`** focuses an element and shows its focus ring until it loses focus. Use it where the user expects to see where focus went, such as when focus returns to a trigger after the keyboard closed a menu.

The ring is the `dub-focus-forced` class, from the a11y structural styles, which a component registers with `StylesRegistry`. See [A11Y.md](../A11Y.md). A theme restyles it through `--dub-focus-ring-width`, `--dub-focus-ring-color` and `--dub-focus-ring-offset`, and in forced colors mode it uses `Highlight`.

## Checking where focus is

- **`isFocusLeaving(event, container)`** says whether a `focusout` takes focus out of a container, rather than to another element inside it.
- **`moveFocus(element)`** moves focus for the user, as into a surface that opens and back out of one that closes. The page does not scroll, and a key still held from before presses nothing until it is let go. Returns whether the element took focus.
- **`isFocusStranded(document, ...leaving)`** says whether focus has nowhere to be, as on the body or inside an element that is leaving the page. A panel that closes uses it to decide whether to return focus to its trigger.

```ts
close(): void {
  const stranded = isFocusStranded(this._document, this._panel.panelElement);
  this._panel.close();
  if (stranded) focusWithIndicator(this._trigger);
}
```

- **`trackLostFocus(container)`** watches a container whose elements a render may remove or move, as the rows of a list, and returns a function that says whether this render took the one that had focus. A user who leaves the container isn't focus lost.

```ts
private readonly _focusLost = trackLostFocus(this._host);

constructor() {
  afterRenderEffect(() => {
    this.rows();
    if (this._focusLost()) this.focus();
  });
}
```

## The origin of focus

`FocusOrigin` names what caused focus: `'keyboard'`, `'mouse'`, `'touch'`, `'program'` for a call in code, or `null` when focus has left. `focusVia()` takes one, and shows the ring only for `'keyboard'`. A component that opens on a key press and on a click passes on which it was.

## The ring's class

`FORCED_FOCUS_CLASS` is the class name, `'dub-focus-forced'`, for code that has to test for the ring or remove it early. The class is taken off when the element loses focus.

## Presses from a screen reader

A screen reader activates a control with pointer events of its own. See [FAKE_EVENTS.md](../fake-events/FAKE_EVENTS.md) for telling them from a real press.
