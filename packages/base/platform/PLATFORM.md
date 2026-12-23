# Durusu Base — Platform

`@durusu/base/platform` is the entry point for facts about where the code runs. It answers two questions the rest of the base keeps asking: which browser is the page running in, and where does an event or a node really sit once shadow roots are involved.

```ts
import { Platform, containsPierceShadowDom, getEventTarget } from '@durusu/base/platform';
```

## Platform

`Platform` is a service with one flag for each fact the base needs about the browser:

| Flag        | `true` when                                                      |
| ----------- | ---------------------------------------------------------------- |
| `isBrowser` | the page runs in a browser, rather than on a server              |
| `isBlink`   | the engine is Blink: Chrome, Edge and other Chromium browsers    |
| `isWebKit`  | the engine is WebKit: Safari, and every browser on iOS           |
| `isGecko`   | the engine is Gecko: Firefox, outside iOS                        |
| `isIos`     | the operating system is iOS or iPadOS                            |
| `isAndroid` | the operating system is Android                                  |
| `hasHover`  | the primary pointer can hover, as a mouse can and a finger can't |

```ts
export class InteractivityChecker {
  private readonly _platform = inject(Platform);

  isTabbable(element: HTMLElement): boolean {
    // iOS Safari only puts a few control types in the tab order unless
    // Full Keyboard Access is switched on, which cannot be detected.
    if (this._platform.isIos && this._platform.isWebKit && !_isPotentiallyTabbableIos(element)) return false;
    // ...
  }
}
```

### When to use it

Use a flag to work around a known difference between engines, where the difference can't be detected directly. The base has a few: iOS Safari keeps most elements out of the tab order, Gecko always tabs to a video, and Mobile Safari fires no `click` on an element that doesn't look clickable. Where a feature can be tested for, test for it instead. A test such as `'popover' in HTMLElement.prototype` stays right as browsers change; a flag that stands in for it goes wrong the day the engine catches up.

`isBrowser` is the flag most code needs. Code that touches the DOM, timers or `window` checks it first, so that it does nothing during server rendering.

### How the engine is detected

The flags are read once, when the service is created, from the user agent, the number of touch points, and the brands in `navigator.userAgentData` where the browser has them.

- **iOS.** A user agent naming an iPhone, iPad or iPod is iOS. So is one that names a Mac but has more than one touch point and WebKit, because iPadOS presents itself as a Mac by default.
- **Blink.** A brand of Chromium, Google Chrome or Microsoft Edge means Blink, even on iOS, where other engines are now allowed. Without such a brand, a `Chrome/`, `Chromium/` or `Edg/` token means Blink, except on iOS, where every browser's user agent looks like Safari's. An unrecognised brand list is ignored rather than taken to mean "not Blink".
- **Gecko.** A `Gecko/` token followed by a number, together with `Firefox/`, means Gecko, outside iOS. The `like Gecko` that almost every other user agent carries does not count.
- **WebKit.** An `AppleWebKit` token, when the engine is neither Blink nor Gecko, means WebKit.

At most one engine flag is ever `true`. Outside a browser, every flag is `false`.

`detectPlatform(probe)` is the function that does this, with the values passed in rather than read from the browser, so it can be tested against any user agent.

### Hover

`hasHover` reads the `(hover: hover)` media query each time, rather than once, because the primary pointer can change while the page is open. Where `matchMedia` is missing, a device with no touch points is taken to have a mouse. Outside a browser, it is `false`.

Components use it to decide whether to react to hover at all. The tooltip only opens on hover where the pointer can hover, and the overlay's outside click detection gives the body a pointer cursor on touch-only devices, so that Mobile Safari fires the `click` it listens for.

### Overriding the flags

Provide `PLATFORM_FLAGS` to replace any of the flags. Each flag given replaces the detected one, and the others stay as detected:

```ts
TestBed.configureTestingModule({
  providers: [{ provide: PLATFORM_FLAGS, useValue: { isWebKit: true, isIos: true } }]
});
```

This is how a test runs a component as Safari on an iPhone would, or as a device without hover would, with `{ hasHover: false }`.

Note that the overrides are applied over flags that have already been detected. Forcing `isBrowser: true` on a server does not detect an engine, so the engine flags stay `false`.

## Shadow DOM

A component with `ViewEncapsulation.ShadowDom`, or a page that embeds web components, puts nodes inside shadow roots. The DOM's own answers then stop matching what the user sees, and these functions give the answers the base needs.

### getEventTarget

Outside a shadow root, an event's `target` is the shadow root's host, not the element inside it the user actually clicked. `getEventTarget(event)` gives that element, by reading the first entry of the event's path:

```ts
document.addEventListener('pointerdown', event => {
  const target = getEventTarget<HTMLElement>(event);
  if (!containsPierceShadowDom(this._panel, target)) this.close();
});
```

Call it while the event is being dispatched, from the listener itself. Once dispatch is over the path is empty, and the function gives `event.target`, which is the host. A closed shadow root keeps its contents out of the path, so for an event from inside one it gives the host as well.

### rootNodeOf

`rootNodeOf(node)` gives the document, shadow root or detached node a node belongs to, as `getRootNode()` does, also in server DOMs that lack it.

### containsPierceShadowDom

`containsPierceShadowDom(parent, child)` says whether `child` is `parent` or is inside it, as `Node.contains` does, but across shadow roots and slots:

- A node inside a shadow root is inside the root's host, and everything around the host.
- Slotted content is inside the elements around its slot, because that is where it is rendered, and not inside the shadow tree's other elements.
- Content with no slot to go in is not rendered in the shadow tree, so it is only inside its light DOM parents.
- A slot passed on into another component's slot, and a component nested in another's light DOM, are followed through every level.

A detached node, a plain document fragment and a template's content are inside nothing outside themselves. A `null` child is inside nothing.

The base uses it wherever "inside" decides behaviour: whether a click landed outside a panel, and whether focus moved to an element inside a monitored one.

## Node checks

`isElement(value)`, `isHtmlElement(value)` and `isNode(value)` check a value by its node type, so they work with no DOM globals, as when rendering on the server, and for nodes from another frame, where `instanceof` fails.
