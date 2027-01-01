# Durusu Base — Interactivity checker

`InteractivityChecker`, a service of `@durusu/base/a11y`, answers two questions about an element: can it take focus, and can Tab reach it. Focus traps, dialogs and popovers ask them to find where focus should go. The browser has no API that answers either directly, so the checker works them out from the element's kind, attributes and style.

```ts
import { InteractivityChecker } from '@durusu/base/a11y';
```

## Two questions

- **`isFocusable(element)`** says whether `focus()` would do anything.
- **`isTabbable(element)`** says whether Tab reaches the element. It assumes the element has already passed `isFocusable()`.

The answers differ most often for an element with `tabindex="-1"`, which takes focus from code but is left out of the tab order.

## Finding where focus goes

Most callers want the list, not the verdict on one element. `tabbables(root)` gives the descendants of an element that Tab can reach, in document order:

```ts
const first = this._checker.tabbables(this._host)[0];
first?.focus();
```

The focus trap, the modal container and the popover panel all use this one query, so that they never disagree about what Tab reaches. The root itself is left out.

`holdsTabbable(root)` only says whether there is one, and stops at the first it finds. Neither counts what lies in an `inert` part of the root, though the root itself may be inert, as a closed panel is.

## Making a scroller reachable

A scroller that holds nothing Tab can reach can't be scrolled by keyboard, unless it takes a `tabindex` itself. `trackTabbableContent(element)` returns a signal that says whether an element holds anything Tab can reach. It follows the content as elements come and go, are disabled or hidden, and as the element's size changes. The scroll area uses it.

`trackScrollerTabStop(element)` measures the scroller too, and says whether it should be a tab stop: its content overflows it, and holds nothing Tab can reach. The splitter's panes and the browser frame's screen use it:

```ts
protected readonly _tabStop = trackScrollerTabStop(() => this._screen().nativeElement);
```

Call either from an injection context. The element is read after the first render.

## What can take focus

An element can take focus when it is of a focusable kind, is not disabled, and is visible.

**Kinds that can take focus:**

- `<input>`, except `type="hidden"`, `<select>`, `<textarea>` and `<button>`
- `<a>` and `<area>` with an `href`
- an element with `contenteditable`, unless it is `"false"`
- the first `<summary>` of a `<details>`
- `<audio>` and `<video>` with `controls`, `<iframe>` and `<object>`
- any element with a numeric `tabindex`, including `-1`

An empty or non-numeric `tabindex`, such as `tabindex=""`, does not count.

**Disabled.** `isDisabled()` reads the element's own `disabled` attribute, so a custom element such as `<durusu-checkbox disabled>` counts too. It also asks the browser's `:disabled`, which covers controls inside a disabled `<fieldset>`, except those in its first `<legend>`.

**Visible.** `isVisible()` asks whether the element renders a box and is not `visibility: hidden`. An element clipped by an ancestor's `overflow: hidden`, or scrolled out of view, is still visible, because it can still take focus. The style is read from the element's own window, so an element inside a frame is judged by the frame's styles.

Pass `{ ignoreVisibility: true }`, an `IsFocusableOptions`, to `isFocusable()` to ask about an element that is about to be shown.

## What Tab reaches

For most elements, `isTabbable()` follows the browser's `tabIndex` property: an element is tabbable when it is 0 or more. The cases below differ. Where they depend on `tabindex`, the checker reads the attribute as written, because the property's defaults differ between engines and element types.

| Case                        | Tabbable                                                    |
| --------------------------- | ----------------------------------------------------------- |
| Editable content            | unless its `tabindex` is -1                                 |
| `<iframe>`, `<object>`      | never, because their contents can't be inspected            |
| Inside a frame              | only when the frame is visible and its `tabindex` is not -1 |
| `<audio>`                   | only with `controls`, and then unless its `tabindex` is -1  |
| `<video>` with a `tabindex` | as its `tabindex` says                                      |
| `<video>` without one       | with `controls`, and always in Gecko                        |
| iOS Safari                  | only text and password inputs, `<select>` and `<textarea>`  |

iOS Safari puts only those few kinds in the tab order unless the user has switched on Full Keyboard Access, which a page cannot detect. The checker assumes it is off.

A frame from another origin can't be inspected; reading its `frameElement` throws. The checker treats the element as not being in a frame.

## Outside a browser

On the server, nothing is visible and nothing is tabbable, so `isVisible()` and `isTabbable()` return `false`.

## In tests

An environment without layout, such as jsdom, renders no boxes, so every element would count as invisible. `tabbables()` notices that the document has no layout and leaves visibility out of its check. To test `isVisible()` or `isFocusable()` directly, give the element a size first.

Provide `PLATFORM_FLAGS` to test the engine-specific cases, such as `{ isIos: true, isWebKit: true }` for iOS Safari.

## How fast it is

`tabbables()` first selects the candidates with one query that matches every kind of element that can take focus. The checker then rules out most of them by their kind and attributes, and reads layout and computed style only for those left. The selector and the kind check must agree: an element the selector missed would be skipped, and a focus trap would wrap round before reaching it.
