# Durusu Base — Overlay

`@durusu/base/overlay` is the engine under every floating surface: selects, menus, comboboxes, autocompletes, date and time pickers, tooltips, popovers, dialogs and drawers. It puts a panel above the page, places it against an anchor or the viewport, keeps it there as the page scrolls, and closes it on Escape or a press outside.

```ts
import {
  anchoredPanel,
  ConnectedPanel,
  connectedDropdownPositions
} from '@durusu/base/overlay';
```

Components use one class, `ConnectedPanel`. They describe the panel with a `PanelConfig` and receive a `PanelRef`. Everything below that is the engine.

```ts
export class MenuTrigger {
  readonly trigger = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly template = input.required<TemplateRef<unknown>>();

  readonly #panel = new ConnectedPanel({
    injector: inject(Injector),
    panelSelector: '.menu',
    content: {
      template: () => this.template(),
      viewContainer: inject(ViewContainerRef)
    },
    buildConfig: () =>
      anchoredPanel(this.trigger.nativeElement, connectedDropdownPositions()),
    lightDismiss: { outsidePointer: true, onDismiss: () => this.#panel.close() }
  });
}
```

`open()` attaches the content and starts the entry once it has rendered. The panel reads the platform and the page's `MotionService` itself, so with motion off each phase ends at once. Pass `animationsDisabled` only to turn a single panel's motion off.

`close()` runs the exit, then detaches the content and calls `onClosed`, once. Opening a panel while it closes rewinds the exit. The panel is kept across opens, and created again when `isStale` says so, when a `responsive` breakpoint flips, or at each open with `recreateOnOpen`. Call `dispose()` when the host is destroyed.

A panel's two-way `open` is `bindOpen()`'s work. It opens and closes the panel as the model is set, after a render, and sets the model as the panel opens and closes by other means. An open the panel refuses sets the model back to `false`.

```ts
readonly menuOpen = model(false);

constructor() {
    bindOpen({
        open: this.menuOpen,
        shown: this._expanded,
        show: () => this.open(),
        hide: () => this.close()
    });
}
```

## How it works

**One element per panel, in the top layer.** There is no overlay container and no host wrapper. Each panel is a single `.dub-overlay__panel` element, mounted last in `body` and shown with `showPopover()` as a manual popover. The top layer is above every stacking context the page has, in the order panels open:

- A sticky header with `z-index: 99999` cannot cover a menu.
- A `transform` or `overflow: hidden` on an ancestor cannot clip one.
- The engine still owns dismissal: `popover="manual"` means the browser never closes a panel by itself.

**Script decides, CSS follows.** For an anchored panel the engine makes the decision no CSS feature makes:

- It takes the first of the preferred positions the panel fits whole.
- If none fits, it takes the most visible one and pushes it on-screen.
- It works out the room left toward the edges the panel grows to, as `--dub-overlay-available-height` and `--dub-overlay-available-width`.

Then it writes that decision as offsets from `anchor()`, under a `position-anchor` naming the trigger. From there the browser keeps the panel on its trigger through every scroll, of the page or of any container round the trigger, in its own layout with no script.

A scroll only re-checks the decision: it reads two boxes and writes nothing unless something changed, such as a flip, a push, or room running short. With a select open, a scroll frame costs no forced layout and no style writes.

**Fallback.** For a point (a context menu at the pointer) or a trigger in a shadow root, the panel is written in viewport pixels and placed again once per frame as the page scrolls. So is every panel in a browser without CSS anchor positioning.

**Viewport panels are CSS alone.** A dialog, a drawer or a sheet is placed by logical insets and auto margins on the fixed panel. Nothing is measured, and the panel's `dir` turns the inline axis, so a change of direction needs no reapply.

**Modality.** A modal panel makes the rest of the page `inert`: the page's own content, and the panels opened before it. These stay usable:

- panels opened from it;
- live regions (`aria-live`);
- modeless layers such as the toast stack (`data-dub-modeless`).

Only the top modal panel is usable; the one beneath it comes back when it closes.

**Scroll lock.** `scroll: 'block'` puts `overflow: hidden` on the root. Its scrollbar goes, gutter and all, so that a backdrop or a full-screen surface covers the whole window, and the root's right padding grows by the scrollbar's width while the lock holds, so that the page's content doesn't shift. A `position: fixed` element ignores that padding. One that spans the window, or sits at its right edge, stays put with `right: var(--dub-scrollbar-width, 0px)`, which the root carries while its scrollbar is away. The page stays where it is, so nothing needs restoring: there is no jump, smooth scrolling is kept, and `position: sticky` and scroll-driven animations keep working. Stacked modals share one lock, and the last one out unlocks the page.

**Native modal dialogs.** A panel opened from inside an open native `<dialog>` shown with `showModal()` mounts inside that dialog, because the dialog makes everything outside it inert. In the top layer the panel still escapes the dialog's box.

## Panel config

| Field                   | Notes                                                                                                                                                                                                   |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `positioning`           | Anchored `{ connectedTo, positions, viewportMargin?, growAfterOpen?, lockPosition?, autoReposition?, transformOriginSelector? }`, or `{ global, margin? }`, `{ offsets }` or `{ edge, size?, inset? }`. |
| `scroll`                | `reposition` (anchored panels follow anyway), `block`, `close` or `none`.                                                                                                                               |
| `closeWhenAnchorHidden` | With `reposition`, closes once the trigger scrolls out of view.                                                                                                                                         |
| `backdrop`              | `none`, `transparent`, `dim`, or a class of your own. `backdropClass` adds more.                                                                                                                        |
| `panelClass`            | Classes on the panel element.                                                                                                                                                                           |
| `properties`            | CSS custom properties on the panel element and its backdrop, such as one open's durations.                                                                                                              |
| `width` … `maxHeight`   | Sizes; numbers are pixels. An anchored panel is no wider than the screen less its margins.                                                                                                              |
| `modal`                 | The page and the panels beneath go out of reach.                                                                                                                                                        |
| `direction`             | Reads the panel's direction. Defaults to the direction at its anchor, or at the body.                                                                                                                   |
| `keydownScope`          | `page`, the default, gives the panel every key while it is the topmost one that listens; `panel` only those pressed inside it.                                                                          |
| `disposeOnNavigation`   | Disposes as the user goes through the history, or a router goes to another path, leaving out the query and the fragment.                                                                                |
| `responsive`            | Overrides at a media query; the panel is rebuilt when it flips.                                                                                                                                         |

Presets: `anchoredPanel(origin, positions)`, `modalPanel()` and `drawerPanel(edge)`. Position chains: `connectedDropdownPositions()` and `connectedFlipChain(primary)`, with `CONNECTED_SIDE_POSITIONS` for a panel beside its origin.

`providePanelConfig()` sets defaults for every panel in the application. Each panel's own config wins over them. There is no default positioning, since every surface places its panel its own way.

```ts
bootstrapApplication(App, {
  providers: [providePanelConfig({ disposeOnNavigation: true })]
});
```

## Lower level

`PanelHost` is one panel: it attaches content, shows the panel, places it and routes keys and outside presses to it. `TopLayer` is the service that mounts panels and owns modality. Its `keepOnTop(element)` keeps a modeless layer above every panel, a dialog's backdrop included; the toast stack uses it. `OverlayAnimationController` drives a panel through the `TransitionPhase`s of `@durusu/base/motion` from its CSS transitions; `ConnectedPanel` uses one. A panel's content attaches `closed`, in its resting style, and the controller moves it to `opening` once that style is committed, so bind the open style to `opening` and `open` both. `open` means the entry has finished. The controller listens for the animated element's own `transitionend`, so nothing needs to forward it.

`resolveOverlaySide()` gives the side of its anchor a panel is drawn from, measured with `inferSideFromGeometry()` and otherwise read from the applied `ConnectedPosition` with `inferConnectedSide()`. Use it for anything directional, such as an arrow. `ArrowTracker` keeps a panel's arrow centred on its anchor and draws it with `arrowPath()`; the tooltip and the popover use it. Its styles are the Sass mixins `overlay-arrow()`, `overlay-arrow-on()` and `overlay-arrow-sides()`, from `@use '@durusu/base' as base`.

Portals (`ComponentPortal`, `TemplatePortal`, `DomPortalOutlet`) are exported here too, since the panel host is built on them. See `portal/PORTAL.md`.

A `Placement` places a panel:

- `AnchoredPlacement` for an anchor;
- `ViewportPlacement` for the viewport.

A `ScrollPolicy` acts on the page scrolling: `PageScrollLock`, `CloseOnScroll` or `CloseWhenAnchorHidden`. `AnchorVisibility` tests whether an anchor is still in view.

## Styling hooks

| Hook                                                                         | What it is                                                                                                         |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `.dub-overlay__panel`                                                        | The panel. The user-agent popover box is undone: no border, padding, background or inset of its own.               |
| `.dub-overlay__panel--leaving`                                               | On a panel while its exit runs; it takes no pointer input.                                                         |
| `.dub-overlay__backdrop`, `--dim`, `--transparent`, `--visible`, `--covered` | The backdrop, shown in the top layer just before its panel. `--covered` fades one under the top modal panel's own. |
| `--dub-overlay-available-height`, `-width`                                   | The room the panel has toward the edges it grows to; use it as a `max-height`.                                     |
| `--dub-overlay-backdrop-color`, `-filter`, `-duration`, `-easing`            | The dim backdrop. `-filter` defaults to `none`; `blur(4px)` blurs the page through the tint.                       |
| `--dub-overlay-z-index`                                                      | Stacking where the top layer is not there: on the server, or in a browser without the Popover API.                 |
| `.dub-scroll-blocked`                                                        | On the root while the page is locked.                                                                              |

The available room is kept exact while it constrains the panel. While the panel fits with room to spare, a scroll leaves it as written, since it changes nothing the panel shows.

## Errors

Mistakes throw errors that name what threw them and say what to do instead:

| Error                                     | When                                                                                                                     |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `[durusu-connected-panel] …`              | `open()` on a panel that has been disposed.                                                                              |
| `[durusu-panel-host] …`                   | `attach()` on a panel that has been disposed, or that already has content (`getPanelAlreadyAttachedError()`).            |
| `[durusu-anchored-placement] …`           | A placement with no positions, or attached to a second panel, or a position whose point is not one of its axis's values. |
| `[durusu-overlay-animation-controller] …` | A warning, in development: `reset()` in the middle of a cycle.                                                           |

## Server rendering

Panels and backdrops opened while rendering on the server are marked with `data-dub-server`. The browser removes them as soon as the top layer starts, so a menu or a dim backdrop rendered on the server never stays over the hydrated page. Content that fails as it is created leaves nothing behind either: the panel, its backdrop and its classes are taken out, and the panel can open again.
