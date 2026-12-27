# Durusu Base — Testing

`@durusu/base/testing` is what Durusu's own tests are written with, and what an application can use
to test the components it builds on Durusu. It holds:

- **Events**: functions that build and send the events a person's input causes.
- **Pointer gestures**: a press, moves and a release, sent where a gesture listens.
- **A `ResizeObserver` mock**: for DOMs that have no `ResizeObserver`, such as jsdom.
- **A frame mock**: a test says when an animation frame passes.
- **Helpers for specs**: a value a test cannot go on without, a repeatable random source, and
  stand-ins for what a headless DOM lacks.
- **Component harnesses**: classes that let a test drive a component through its own terms
  instead of its markup.

Nothing in this entry point belongs in an application bundle. Import it from spec files only.

## Events

Each kind of event has a `create*` function that builds it and a `dispatch*` function that builds
and sends it. Use `create*` when the test needs to adjust the event before sending it.

```ts
import { createKeyboardEvent, dispatchEventOn, dispatchMouseEvent } from '@durusu/base/testing';

dispatchMouseEvent(button, 'click', 10, 20);

const escape = createKeyboardEvent('keydown', 'Escape');
dispatchEventOn(panel, escape);
expect(escape.defaultPrevented).toBe(true);
```

| Kind     | Create                | Dispatch                | Notes                                         |
| -------- | --------------------- | ----------------------- | --------------------------------------------- |
| Plain    | `createFakeEvent`     | `dispatchFakeEvent`     | Bubbles unless told not to.                   |
| Mouse    | `createMouseEvent`    | `dispatchMouseEvent`    | Takes a point, a button and modifier keys.    |
| Pointer  | `createPointerEvent`  | `dispatchPointerEvent`  | A primary mouse unless the options say not.   |
| Touch    | `createTouchEvent`    | `dispatchTouchEvent`    | Carries one touch.                            |
| Keyboard | `createKeyboardEvent` | `dispatchKeyboardEvent` | Takes a key, an optional key code, modifiers. |

Every `dispatch*` function returns the event it sent, so that a test can check
`defaultPrevented` or anything else a listener changed. `dispatchEventOn` sends an event you built
yourself.

The events are built to look the same to a listener, whatever it reads:

- **Coordinates.** A mouse event's client, page and screen coordinates are all set from the one
  point.
- **Buttons.** `buttons` reports the button that is held: 1 for the main button, 4 for the middle
  one, 2 for the secondary one.
- **Keys.** `key` is always set. When a key code is given, `keyCode` and `which` are set too.
- **Touches.** `touches`, `targetTouches` and `changedTouches` all hold the one touch, and its
  identifier is always 0. So the start, moves and end of a gesture are seen as one finger.
- **Pointers in DOMs without `PointerEvent`.** Some headless DOMs have no `PointerEvent`
  constructor. There, `createPointerEvent` builds a mouse event with `pointerId`, `pointerType`,
  `isPrimary`, `width`, `height` and `pressure` set on it.

All events cross shadow roots (`composed: true`) and can be cancelled.

### Modifier keys

Mouse and keyboard events take a `ModifierKeys` object. A key that is left out is not held.

```ts
dispatchMouseEvent(row, 'click', 0, 0, 0, { shift: true });
dispatchKeyboardEvent(list, 'keydown', 'a', undefined, { control: true });
```

### Typing

`typeInElement` types into an input or a textarea as a person would. It focuses the element, then,
for each character, sends `keydown`, adds the character to the value, sends `input`, and sends
`keyup`. The text goes after what the field already holds. `clearAndType` empties the field,
reports that with an `input` event, and then types.

```ts
typeInElement(input, 'abc'); // '' becomes 'abc', with three input events
clearAndType(input, 'new'); // 'abc' becomes 'new'
```

### Focus in a headless DOM

A DOM that never renders may focus nothing, so `focus()` and `blur()` fire no event there.
`patchElementFocus(element)` replaces both methods on one element with ones that fire `focus` and
`blur` without bubbling, as a browser does. Use it when the code under test listens for those
events.

## Pointer gestures

`pressOn`, `movePointerTo` and `releasePointer` send the three parts of a drag:

```ts
import { movePointerTo, pressOn, releasePointer } from '@durusu/base/testing';

pressOn(handle, { clientX: 10, clientY: 10 });
movePointerTo({ clientX: 10, clientY: 60 });
releasePointer({ clientX: 10, clientY: 60 });
```

The press is sent to the element. The moves and the release are sent to the document, because once
a drag has started the pointer is rarely over the element it started on, and code that follows a
gesture listens on the document.

Every event has the pointer id 1 unless `init` gives another, so that code which matches a
gesture's events by id sees them as one pointer. Each function returns the event it sent.

## The ResizeObserver mock

jsdom has no `ResizeObserver`, and the browser's observer reports sizes only after layout, which a
test cannot wait for. The mock stands in for both: code under test constructs it as it would the
real one, and the test says when an element has changed size.

```ts
import { ResizeObserverControl, installResizeObserverMock, uninstallResizeObserverMock } from '@durusu/base/testing';

let resizeObserver: ResizeObserverControl;

beforeEach(() => (resizeObserver = installResizeObserverMock()));
afterEach(uninstallResizeObserverMock);

it('lays out again when the viewport resizes', () => {
  // …
  resizeObserver.resize(viewport);
  expect(/* … */);
});
```

- `installResizeObserverMock()` puts `MockResizeObserver` in place of the global
  `ResizeObserver`, forgets the observers of earlier tests, and returns a control.
- `resize(...elements)`, on the control or imported on its own, sends a batch for those elements to
  every observer that watches them. An observer gets entries only for elements it observes. A
  disconnected observer gets nothing, as in the browser.
- `isObserved(element)`, on the control, and `observersWatching(element)` say whether, and by how
  many observers, an element is watched. Use them to check that a component stops observing when
  it is destroyed.
- `uninstallResizeObserverMock()` restores the `ResizeObserver` that was there before. In jsdom
  that means there is none again. In a real browser, the browser's own comes back.

Entries carry only their `target`. The mock does not measure anything, so code that reads
`contentRect` or the box sizes should read sizes from the element instead, or the test should set
up the element so that those reads give the sizes it wants.

## The frame mock

Code that waits for an animation frame would make a test wait for a timer. The mock queues the
callbacks instead, and the test runs them.

```ts
import { FrameControl, installFrameMock, uninstallFrameMock } from '@durusu/base/testing';

let frames: FrameControl;

beforeEach(() => (frames = installFrameMock()));
afterEach(() => uninstallFrameMock());

it('settles two frames after a change with no transition', () => {
  // …
  frames.run(2);
  expect(/* … */);
});
```

- `installFrameMock()` puts a queue in place of the window's `requestAnimationFrame` and
  `cancelAnimationFrame`, forgets the callbacks of earlier tests, and returns a control.
- `run(count)`, on the control, runs that many frames, one by default. A frame runs the callbacks
  asked for before it began, so one asked for during a frame waits for the next.
- `pending()`, on the control, is the number of callbacks waiting.
- `uninstallFrameMock()` restores the window's own functions.

## Values a test depends on

`required(value, what)` returns a value that a test cannot go on without, and
fails the test with `Expected <what> to be present.` when it is `null` or
`undefined`. It narrows the type, so no `!` is needed:

```ts
const panel = required(document.querySelector('.dub-overlay__panel'), 'the panel');
```

## Specs that hold in any DOM

DOMs used for tests differ in details a spec can trip on. These helpers keep a spec to what it means:

- `cssValue(property, value)` gives a CSS value as this DOM writes it back. One DOM keeps
  `translate3d(20px, 40px, 0)` and another writes `translate3d(20px, 40px, 0px)`, so compare
  against `cssValue('transform', 'translate3d(20px, 40px, 0)')` rather than a literal.
- `emulateCssSupports(test)` makes `CSS.supports()` answer by `test`, which gets each condition as
  `property: value`, and returns the undo. A spec of a code path that depends on a CSS feature,
  such as anchor positioning, pins the answer so that it runs the same path everywhere.
- `provideDocumentDirection(direction)` sets the document's direction for one test.
- `nextFrame()` waits long enough for an animation frame to have run.
- `emulateInert()` gives jsdom the `inert` property and inert content refusing focus, where missing.
- `emulatePopover()` gives jsdom `showPopover()`, `hidePopover()` and `:popover-open` bookkeeping.
  It returns `{ shown, isOpen, restore }`, and throws as browsers do when a popover is shown twice
  or while detached.
- `seededRandom(seed)` gives a repeatable random source, with `next`, `int`, `float`, `chance`,
  `pick` and `shuffle`, for randomized specs that fail the same way every run.

```ts
let restore: () => void = () => undefined;
beforeEach(() => (restore = emulateCssSupports(() => false)));
afterEach(() => restore());
```

## Component harnesses

A harness answers questions about one component in that component's terms. A test that uses one
reads like the component's documentation, and keeps passing when the component's markup changes.

```ts
const loader = TestbedHarnessEnvironment.loader(fixture);
const counter = await loader.getHarness(CounterHarness);

await counter.add();

expect(await counter.count()).toBe(1);
```

### Writing a harness

Extend `ComponentHarness`, give the class a static `hostSelector`, and find the parts of the
component with the protected locator methods:

```ts
class CounterHarness extends ComponentHarness {
  static hostSelector = 'app-counter';

  private readonly _count = this.locatorFor('.count');
  private readonly _add = this.locatorFor('.add');

  async count(): Promise<number> {
    return Number(await (await this._count()).text());
  }

  async add(): Promise<void> {
    await (await this._add()).click();
  }
}
```

| Locator                        | Returns a function that gets…                     |
| ------------------------------ | ------------------------------------------------- |
| `locatorFor(selector)`         | the first matching element, and fails without one |
| `locatorForOptional(selector)` | the first matching element, or null               |
| `locatorForAll(selector)`      | every matching element                            |
| `harnessFor(query)`            | the first matching harness, and fails without one |
| `harnessForAll(query)`         | every matching harness                            |

A locator looks inside the harness's host element, and at the host itself, so a harness can read
state that the component keeps on its host. Create locators as fields: each call of the function
they return looks again, so a harness never holds on to an element that has since been replaced.

### Filtering

Give the harness a static `with()` that returns a `HarnessPredicate`. `addOption` adds a condition
for a filter field only when the field was given, so every field of the filter can be optional:

```ts
static with(filters: { label?: string | RegExp; count?: number } = {}) {
    return new HarnessPredicate(CounterHarness)
        .addOption('label', filters.label, (harness, label) =>
            matchesText(harness.label(), label)
        )
        .addOption('count', filters.count, async (harness, count) =>
            (await harness.count()) === count
        );
}
```

```ts
const counter = await loader.getHarness(CounterHarness.with({ label: /^Total/ }));
```

`matchesText` compares a string with both sides trimmed, and tests a pattern against the trimmed
text. `add(description, matches)` adds a condition that is not tied to a filter field.

When nothing matches, the error names the harness and every condition asked for, such as
`Found no CounterHarness with label = "Total", count = 3`.

### Loaders

`TestbedHarnessEnvironment` finds harnesses and elements in a `TestBed` fixture:

- `loader(fixture)` looks inside the fixture's root element.
- `documentLoader(fixture)` looks in the whole body, for what a component renders elsewhere, such
  as an overlay panel or a dialog.
- `harnessForFixture(fixture, HarnessClass)` makes a harness for the fixture's root element itself,
  for a fixture created straight from the component.

A loader can find harnesses (`getHarness`, `getHarnessOrNull`, `getAllHarnesses`, `hasHarness`,
`countHarnesses`), elements (`getElement`, `getAllElements`), and loaders for a part of the page
(`getChildLoader`, `getAllChildLoaders`). Results come in document order. The methods that get one
thing fail when there is none. Use `getHarnessOrNull`, or get every match, when absence is part of
what the test checks.

### Settling

Every lookup, and every interaction through a `TestElement`, runs change detection and waits for
the fixture to become stable before it resolves. A test therefore needs no `detectChanges()` or
`whenStable()` between a harness's actions and its reads:

```ts
fixture.componentInstance.items.set([]);
expect(await loader.countHarnesses(RowHarness)).toBe(0); // the change is rendered first
```

### TestElement

A harness reaches the page only through `TestElement`, whose methods are all asynchronous. In unit
tests it is a `UnitTestElement` over the real DOM element. The same harness can later run against
a browser driver that implements the interface.

| Method                                     | What it does                                                  |
| ------------------------------------------ | ------------------------------------------------------------- |
| `click(modifiers?)`                        | Sends a mouse down, a mouse up and a click.                   |
| `hover()`, `mouseAway()`                   | Sends the enter and over events, or the out and leave events. |
| `focus()`, `blur()`                        | Focuses or blurs the element.                                 |
| `sendKeys(text, modifiers?)`               | Types after what the field holds, as `typeInElement` does.    |
| `pressKey(key, modifiers?)`                | Sends a key down and a key up.                                |
| `setValue(value)`                          | Replaces the value at once, and sends one `input` event.      |
| `dispatchEvent(name, data?)`               | Sends any event, with `data` set on it before it is sent.     |
| `text({ exclude? })`                       | Gets the visible text, without hidden parts or `exclude`.     |
| `getAttribute`, `getProperty`, `hasClass`  | Reads the element.                                            |
| `getDimensions()`, `getCssValue(property)` | Reads its box and its computed style.                         |
| `isFocused()`, `matchesSelector(selector)` | Says whether it has focus, or matches a selector.             |

`text()` and `visibleText(element)` leave out anything `hidden` or `aria-hidden="true"`, so that
decoration and text meant only for assistive technology stay out of expectations. They trim the
text and collapse runs of whitespace.
