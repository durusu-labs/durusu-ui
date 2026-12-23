# Durusu Base — Interaction

`@durusu/base/interaction` is the entry point for what a person presses. It holds `Pressable`, the behaviour under every Durusu button, and two functions that read a control's state from its attributes. It has no look and no inputs: the styled components host it, and you can use it under a skin of your own.

```ts
import { hasAccessibleName, isBlocked, Pressable } from '@durusu/base/interaction';
```

## `Pressable`

Selector: `[durusuPressable]`. Exported as `durusuPressable`.

Gives a native `<button>` or `<a>` what the platform leaves out. Its state is the element's own attributes: while it is `disabled`, or `aria-disabled="true"` or `aria-busy="true"` is set, a press (`click` or `auxclick`) is swallowed in the capture phase, before any handler of yours, so no form is submitted and no link is followed. The element stays focusable.

In development it warns of a control with no name, and of `disabled` on an `<a>`, which has no such attribute.

```html
<button durusuPressable type="button" class="my-button" [attr.aria-busy]="saving()">Save</button>
```

| Method                     |                                                                               |
| -------------------------- | ----------------------------------------------------------------------------- |
| `focus(options?, origin?)` | Focuses the element. With an origin of `'keyboard'`, it shows the focus ring. |

## Functions

| Function                     |                                                                                                                                         |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `isBlocked(element)`         | Whether pressing the element does nothing right now: it is `disabled`, or its `aria-disabled` or `aria-busy` is `true`.                 |
| `hasAccessibleName(element)` | Whether the element has a name, from `aria-label`, `aria-labelledby`, `title` or visible text. Content marked `aria-hidden` gives none. |
