# Durusu UI — Popover

A small surface anchored to a trigger, for a light task: richer than a tooltip, lighter than a dialog. Anything interactive that would have gone in a tooltip goes here. Keep it short: a form of more than three fields is a dialog or a drawer.

```html
<button [popoverTriggerFor]="rename">Rename</button>

<durusu-popover #rename>
  <h3 popoverTitle>Rename board</h3>
  <p>Everyone on the board sees the new name.</p>
  <input aria-label="Board name" [value]="name()" (input)="name.set($any($event.target).value)" />
  <div popoverActions>
    <button popoverClose>Cancel</button>
    <button popoverClose (click)="save()">Save</button>
  </div>
</durusu-popover>
```

```ts
import { PopoverModule } from '@durusu/ui/popover';
// or the parts: Popover, PopoverTrigger, PopoverTitle, PopoverActions, PopoverClose, PopoverContent
```

## Parts

| Part                           | What it does                                                                                      |
| ------------------------------ | ------------------------------------------------------------------------------------------------- |
| `[popoverTriggerFor]`          | Opens the popover on click, and owns placement, dismissal, focus and the trigger's ARIA.          |
| `<durusu-popover>`             | Declares the content. It renders nothing in place.                                                |
| `[popoverTitle]`               | The heading. It names the popover, unless the popover has an `aria-label` or `aria-labelledby`.   |
| `[popoverActions]`             | The row of buttons, at the end by default. `align` takes `start`, `center` or `end`.              |
| `[popoverClose]`               | Closes the popover when clicked, and returns focus to the trigger. A button gets `type="button"`. |
| `<ng-template popoverContent>` | Content created at each open and destroyed at each close, so it starts fresh.                     |

Content written straight into `<durusu-popover>` is created with the page and kept, so a draft typed into it survives a close.

## `<durusu-popover>`

| Input             | Type                                    | Default         | Notes                                                 |
| ----------------- | --------------------------------------- | --------------- | ----------------------------------------------------- |
| `position`        | `'top' \| 'bottom' \| 'start' \| 'end'` | `'bottom'`      | Preferred side. `start` and `end` mirror under RTL.   |
| `showArrow`       | `boolean`                               | config (`true`) | Whether it draws an arrow that points at the trigger. |
| `aria-label`      | `string`                                | none            | The name, for a popover with no visible title.        |
| `aria-labelledby` | `string`                                | the title       | The ID of the element that names it.                  |
| `panelClass`      | `string \| string[]`                    | none            | Classes on the overlay pane, after the config's.      |

Outputs `opened` (once it has entered) and `closed` (once it has left). `id` is the ID of its dialog element. `isOpen()` and `close()`. `exportAs: 'durusuPopover'`.

## Trigger

| Input / output      | Notes                                                                                                                    |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `popoverDisabled`   | Ignores clicks, makes `open()` do nothing, and closes an open popover.                                                   |
| `popoverOpenChange` | Two-way, `[(popoverOpen)]`: whether the popover is open. An open it refuses, as while disabled, sets it back to `false`. |
| `popoverOpened`     | Fires once the popover has entered.                                                                                      |
| `popoverClosed`     | Fires once it has left. A popover closed before it entered fires neither.                                                |

Methods through `exportAs: 'popoverTrigger'`: `open()`, `close(restoreFocus?)`, `toggle()` and `isOpen()`, which turns false as soon as a close starts. The trigger carries `aria-haspopup="dialog"`, `aria-expanded`, and `aria-controls` while open.

One popover can serve several triggers. It shows at the last one opened.

## Behaviour

- **One at a time.** Opening a popover closes every other, except the popovers it is nested in.
- **Escape** closes it from anywhere while it is the top-most overlay, and returns focus to the trigger. A modified or already-handled Escape is left alone.
- **A click outside** closes it and leaves focus where the click put it. The trigger's own click toggles it. The offset around the surface lets clicks through to the page.
- **Tab out** closes it when focus leaves both the popover and its trigger, without pulling focus back.
- **Focus** moves in as it starts to enter: to the first tabbable element (`autoFocus: 'first-tabbable'`), the dialog itself (`'panel'`, or when nothing in it takes focus), or nowhere (`false`). Focus that moved on during the open is left alone.
- **Placement.** It tries its side, then the opposite side. It never jumps to the other axis. Near a viewport edge it is pushed along its trigger, with its arrow still on the trigger, and too tall for the room it shrinks beside its trigger and scrolls, rather than covering it.
- **Scroll** (`scrollBehavior`): `reposition` follows the trigger and closes once it leaves theview, `close` closes at once, and `block` stops the page scrolling.
- **Nested** popovers, opened from a trigger inside another, keep their parent open and close with it. A popover on its way out opens none.
- **Modal** (`modal`): an invisible backdrop blocks the page and closes the popover on a click, Tab stays inside, and the dialog is `aria-modal`. It behaves as a small dialog.
- The overlay pane is created once and reused for every open.

## Accessibility

The surface is a `role="dialog"`, without `aria-modal` unless it is modal. A `popoverTitle` names it; give a popover with no visible title an `aria-label`. The `aria-label` and `aria-labelledby` written on `<durusu-popover>` move to the dialog, so the empty element names nothing. `popoverClose` and `popoverTitle` find their popover through the content's declaration, though the content renders in the overlay.

## Configuration

```ts
providers: [providePopoverConfig({ modal: true, autoFocus: 'panel' })];
```

Nested providers merge over the ones above them.

| Field                 | Default            | Notes                                                                                                             |
| --------------------- | ------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `modal`               | `false`            | Modal, behind an invisible backdrop.                                                                              |
| `backdropClass`       | `[]`               | Classes on the backdrop.                                                                                          |
| `closeOnOutsideClick` | `true`             |                                                                                                                   |
| `closeOnEscape`       | `true`             |                                                                                                                   |
| `restoreFocus`        | `true`             | Focus back to the trigger after a close by key or by code.                                                        |
| `autoFocus`           | `'first-tabbable'` | `'first-tabbable'`, `'panel'` or `false`.                                                                         |
| `showArrow`           | `true`             | Whether popovers draw an arrow. A popover's `showArrow` input wins.                                               |
| `viewportMargin`      | `8`                | Pixels kept from the viewport's edge: the spec's 8px. An invalid value falls back to it, with a dev-mode warning. |
| `scrollBehavior`      | `'reposition'`     | `'reposition'`, `'close'` or `'block'`.                                                                           |
| `panelClass`          | `[]`               | Classes on every popover's pane, as a theming scope.                                                              |

## Theming

The popover carries `duc-popover--top`, `--bottom`, `--start` or `--end` for the side it landed on, which may differ from the one asked for. Like `position`, the names are logical. It renders in a body-level overlay, so theme it at `:root`, or scope it through `panelClass`:

```scss
@use '@durusu/ui' as durusu;

.wide-popover {
  @include durusu.popover-overrides((width: 24rem, padding: 24px, offset: 12px));
}
```

`popover-overrides()` fails the build on a name it does not know. The tokens are the design system's popover spec:

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

The panel's 1px `outline-subtle` hairline holds its edge, and a subtle `elevation-2` lifts it off the page.

### Arrow

Popovers draw an arrow by default, as tooltips do. It points at the centre of the trigger: when the popover is pushed along a viewport edge, the popover moves and the arrow stays on the trigger, clear of the rounded corners. A shrunk popover keeps its side and its arrow, and only its body scrolls. The arrow takes `background-color`, and the hairline traces it. Turn it off with `[arrow]="false"`, or for a subtree with the config's `arrow`.

### Motion

The popover fades in while it slides `enter-distance` out from its trigger, and fades out where it is. There is no zoom, since a scaled panel is drawn resampled, and its hairline and text blur while it moves. With reduced motion it only fades. While it leaves, the pointer goes through it.
