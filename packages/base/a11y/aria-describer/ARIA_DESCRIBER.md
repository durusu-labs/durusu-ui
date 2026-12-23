# Durusu Base — Aria describer

`AriaDescriber`, a service of `@durusu/base/a11y`, gives an element a description that assistive technology reads but the page does not show. A screen reader announces an element's name, then its role, then its description, so the description is the place for anything that adds to the name: a tooltip's text, a shortcut, a hint.

```ts
import { AriaDescriber } from '@durusu/base/a11y';
```

## Describing an element

`describe()` adds a description, and `removeDescription()` takes it away. 
Call them as the description changes, and remove it when the element is done with it:

```ts
export class Tooltip {
  private readonly _ariaDescriber = inject(AriaDescriber);
  private _description = '';

  private _updateDescription(message: string): void {
    if (this._description) {
      this._ariaDescriber.removeDescription(this._host, this._description, 'tooltip');
    }
    if (message) this._ariaDescriber.describe(this._host, message, 'tooltip');
    this._description = message;
  }
}
```

The role, here `'tooltip'`, is optional. It is set on the element that holds
the message, and must be passed again to remove the description, because
messages with the same text and different roles are kept apart.

## Text and element messages

A message is either text or an element.

- **Text.** The describer creates an element for the text, gives it an ID, and
  puts it in a hidden container at the end of the body, or of the shadow root the
  described element is in, where its ID can be found. The element being
  described references it through `aria-describedby`.
- **An element.** An element already in the page, such as a visible hint, is
  referenced as it is. The describer gives it an ID if it has none, and never
  moves or removes it.

## Shared messages

Elements described with the same text and role share one message element. A
page with forty buttons that each say "Opens in a new tab" holds the text
once. The describer counts the elements that reference each message, and
removes a message it created once the last of them lets go of it.

An element message is forgotten the same way, once nothing references it, so
that the describer does not keep a consumer's element in memory after it
leaves the page.

## What is not added

- **Blank text.** A message that is empty or only whitespace describes
  nothing.
- **Text equal to the label.** When the text matches the element's
  `aria-label`, a screen reader would announce it twice, as the name and as the
  description, so it is skipped.
- **Anything that is not text or an element.** The types allow only those two,
  but a value from a template can be anything. A number is read as text;
  `null`, `undefined` and other objects are ignored, as is a host that is not an
  element.
- **A second reference.** Describing an element twice with the same message
  adds one reference.

## Keeping the element's own references

The describer adds its IDs to `aria-describedby` alongside any the element
already has, and removes only its own. An element that a template describes
with `aria-describedby="hint"` keeps `hint` through every change.

## How messages are hidden

The container carries the `dub-assistive-only` class, which takes it out of
the layout, and `visibility: hidden`, which also keeps the text out of find in
page and text selection. Assistive technology still reads the messages,
because a description includes hidden content when `aria-describedby`
references it directly, as the
[accessible name computation](https://www.w3.org/TR/accname-1.2/) defines.

The describer registers `_A11yStylesLoader` with the styles registry, so the
class is defined wherever the describer is used.

## Server rendering and teardown

A container rendered on the server is marked with `data-server`. The
describer in the browser removes it when it creates its own container, since
it holds no reference to the server's messages.

When the describer is destroyed with its application, it removes the
container and every reference it added. It marks each element it describes
with the `dub-describedby-host` attribute, whose value is the describer's own ID, so it
cleans up only its own elements. Another application in the page, with a
describer of its own, keeps its descriptions.

## ID reference helpers

The describer is built on three functions that edit an attribute holding a
list of IDs, which can be used on their own, as the live announcer does with
`aria-owns`:

| Function                                         | What it does                                        |
| ------------------------------------------------ | --------------------------------------------------- |
| `getAriaReferenceIds(element, attribute)`        | Reads the IDs, in order, ignoring stray whitespace. |
| `addAriaReferencedId(element, attribute, id)`    | Adds an ID at the end, unless it is already there.  |
| `removeAriaReferencedId(element, attribute, id)` | Removes an ID, and the attribute once it is empty.  |

Adding and removing take an `AriaReferenceAttribute`: `aria-controls`,
`aria-describedby`, `aria-details`, `aria-flowto`, `aria-labelledby` or
`aria-owns`. `aria-activedescendant` and `aria-errormessage` are left out,
because each references a single element, and a second ID would make them
invalid. `getAriaReferenceIds()` reads any attribute.

Removing an ID that is not there leaves the attribute untouched, so that
attribute observers are not notified for nothing.
