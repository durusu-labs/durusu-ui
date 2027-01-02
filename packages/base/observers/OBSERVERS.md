# Durusu Base — Observers

`@durusu/base/observers` is the entry point for watching elements change. `SharedResizeObserver` tells components when an element changes size, and `observeContent()` tells them when the text or elements inside one change. A textarea that grows with its content, a toolbar that moves items into an overflow menu, a virtual list that needs its viewport's height: each reacts to a size it can't know in advance.

```ts
import { FitText, observeContent, SharedResizeObserver } from '@durusu/base/observers';
```

## Watching an element

Call `observe()` with the element and a callback, and keep the function it returns:

```ts
export class Toolbar {
  constructor() {
    const stop = inject(SharedResizeObserver).observe(this._host, entry => {
      this._width.set(entry.contentRect.width);
    });
    inject(DestroyRef).onDestroy(stop);
  }
}
```

The callback, a `ResizeCallback`, receives the `ResizeObserverEntry` for that element alone. Call the returned function to stop. Calling it again does nothing.

The third argument picks the box whose size is watched: `'content-box'`, the default, `'border-box'` or `'device-pixel-content-box'`.

## Why it is shared

A form with fifty fields would otherwise create fifty `ResizeObserver`s, each with its own callback queue and its own place in the browser's observation loop. The service keeps one observer for each box option, for the whole application, and hands each entry to the callbacks registered for its element.

- **One registration per callback.** Callbacks are kept by function identity, so registering the same function twice for one element registers it once.
- **One observation per element.** An element is observed once, however many callbacks it has, and unobserved when its last callback stops.
- **No idle observers.** An observer with nothing left to watch disconnects, and a new one is created when it is next needed.

## How callbacks are called

- A callback added while a batch is being delivered waits for the next batch.
- A callback removed during delivery, by an earlier one, is not called.
- A callback that throws doesn't stop the others. Its error goes to Angular's `ErrorHandler`, because the observer is shared by the whole application, and one faulty consumer must not starve the rest.

## Outside the browser

On the server, and anywhere `ResizeObserver` is missing, `observe()` does nothing and returns a function that does nothing. Callers need no check of their own.

## Teardown

When its injector is destroyed, the service disconnects every observer. `destroy()` does the same on demand. A stop function called afterwards does nothing, and the service can still observe again.

## In tests

jsdom has no `ResizeObserver`. `@durusu/base/testing` provides a mock that the service uses as it would the real one:

```ts
import { installResizeObserverMock, resize, uninstallResizeObserverMock } from '@durusu/base/testing';

beforeEach(() => installResizeObserverMock());
afterEach(uninstallResizeObserverMock);

it('reflows when the toolbar is resized', () => {
  setWidth(toolbar, 200);
  resize(toolbar);
  // ...
});
```

`resize(...elements)` delivers a batch for those elements, as the browser would after layout. `observersWatching(element)` counts the live observers watching an element, and `MockResizeObserver.instances` lists every observer
created since the mock was installed.

## Watching content

`observeContent()` calls a function whenever the text or the child elements inside a node change, and returns a function that stops watching:

```ts
const stop = observeContent(label, () => this._text.set(label.textContent ?? ''));
inject(DestroyRef).onDestroy(stop);
```

It watches the whole subtree for added and removed nodes and for edited text. Attribute changes are not content, so they don't call it.

Changes to comments alone are ignored. Angular's `@if`, `@for` and `@switch` add, remove and edit comment nodes as they render, and none of that is content a person sees. Reacting to it would rerun a check, or replay an animation, for nothing. A batch of changes calls the function once.

On the server, and anywhere `MutationObserver` is missing, it does nothing and returns a function that does nothing.

## Fitting a line of text

`[durusuFitText]` keeps one line of text inside its parent: a line wider than the parent is scaled down to its width, and one that fits is left as it is. It measures again when either changes size, so new text, a theme's type and a font that arrives late are all fitted.

```html
<div class="ring__inside"><span class="ring__value" durusuFitText>480 ms</span></div>
```

```scss
@use '@durusu/base' as base;

.ring__value {
    @include base.fit-text-line;
    @include base.fit-text-part;
}
```

`fit-text-line` keeps the line whole and sets how far it is scaled, to three fifths of its size unless given another `$min-scale`. `fit-text-part` cuts a longer line short with an ellipsis; put it on the line, or on each part of a line that has several. On the server nothing is scaled.
