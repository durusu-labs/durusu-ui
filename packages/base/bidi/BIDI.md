# Durusu Base — Bidi

`@durusu/base/bidi` is the text direction entry point of the base. It tells components
whether a region of the page reads left to right or right to left, as a `Direction` of `'ltr'` or `'rtl'`. Components that lay things out by side need it: a menu opens on the end of its trigger, a slider's minimum sits at the start, and the arrow keys move through tabs in reading order.

```ts
import { getDirection } from '@durusu/base/bidi';
```

## One source

The DOM is the only source of direction. A component reads the direction at its own element when it needs it, at the moment it needs it:

```ts
const rtl = getDirection(this._host) === 'rtl';
```

There is no injected direction and no directive. Set `dir` on any element, as HTML does, and everything inside takes it:

```html
<section dir="rtl">
  <durusu-slider />
</section>
```

`getDirection(element)` gives the direction in effect at an element: the nearest ancestor with a valid `dir`, or else its document's direction. It follows the flat tree, so slotted content takes its slot's direction, and content in a shadow root takes its host's. An empty or unrecognised `dir` is passed over, as the browser does.

Read it in an event handler, a measurement or `afterRenderEffect`, not in a `computed`, because a change of `dir` is not a signal. A component that has to follow a change at once, such as a badge pinned to a corner, watches its own `dir` attribute with a `MutationObserver`.

## `auto`

On an element, `dir="auto"` resolves as the browser resolves it: from the element's text, the first strongly directional character deciding. Where the DOM supports `:dir()`, the browser's own answer is used. An input or a textarea reads its value.

For the document itself, `resolveDirection('auto')` resolves from the user's locale, `navigator.language`, since layout has to be settled before the content is known.

## Locales

`isRtlLocale(locale)` says whether a BCP 47 locale is written right to left. An explicit script decides (`az-Arab` is right to left, `ar-Latn` left to right), and without one the language's default script does. Only the subtags before the first extension are read. Private use and grandfathered tags carry no direction. It never throws, and anything it can't read is left to right.

## Other helpers

| Function                               | What it does                                                         |
| -------------------------------------- | -------------------------------------------------------------------- |
| `resolveDirection(value)`              | Resolves a `dir` value. Absent and unrecognised values give `'ltr'`. |
| `isDirValue(value)`                    | Says whether HTML's `dir` recognises a value.                        |
| `resolveDocumentDirection(body, html)` | Resolves a document's direction from its two `dir` values.           |

All three ignore case.

## In tests

Set `dir` on the element under test, or on `<html>` and remove it after the test, so that the layout of other tests is not shifted.
