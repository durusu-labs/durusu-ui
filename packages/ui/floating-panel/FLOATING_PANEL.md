# Durusu UI — Floating panel

A floating panel is a small window over the page that people drag by its header, resize from any edge or corner, and minimize or maximize from its title bar. The page under it keeps working, which suits an inspector, a font or color palette, or notes kept open beside the work. When a task should stop everything else until it's done, use a dialog (`@durusu/ui/dialog`) instead.

```ts
import {
  FloatingPanel,
  FloatingPanelModule,
  provideFloatingPanelConfig,
  provideFloatingPanelLabels
} from '@durusu/ui/floating-panel';
```

```html
<button durusuButton="outlined" [floatingPanelTriggerFor]="inspector">Inspector</button>

<durusu-floating-panel #inspector label="Inspector">
  <ng-template>
    <div floatingPanelContent>…</div>
  </ng-template>
</durusu-floating-panel>
```

## How it behaves

- It is a dialog that is not modal: it has the role `dialog` and is named by its `label`, the page stays in use, nothing is inert and Tab is not held.
- It opens in the middle of the viewport, or at its `position`, and takes focus. Closing it gives focus back to where it was.
- It always stays inside the viewport: a drag stops at the edges, and a window resize brings it back in.
- A press anywhere in a panel raises it over the other panels.
- Its content is in an `<ng-template>`, created as it opens and destroyed as it closes. The panel keeps its position, size and stage, so it comes back where it was left. Minimized, the content stays as it was, typed text and scroll position included.
- Escape does not close it, since work goes on around it. `closeOnEscape` turns that on for a panel that is quick to bring back.

## Anatomy

| Part      | Notes                                                                                           |
| --------- | ----------------------------------------------------------------------------------------------- |
| title bar | Shows the `label`, and is the handle the panel moves by. A double click maximizes, or restores. |
| controls  | Minimize, maximize or restore, and close: small icon buttons at the end of the title bar.       |
| content   | `floatingPanelContent`. Padded, and it scrolls when the panel is smaller than it.               |
| footer    | Optional: `floatingPanelFooter`, a row at the foot for a status or actions.                     |
| handles   | The four edges and four corners, which resize. They are invisible and show the resize pointers. |

`flush` on `floatingPanelContent` drops its padding and its scroll, for content that fills the panel edge to edge.

## Inputs and outputs

| Member          | Default        | Notes                                                                                      |
| --------------- | -------------- | ------------------------------------------------------------------------------------------ |
| `label`         | required       | The title shown in the title bar, and the panel's accessible name.                         |
| `[(open)]`      | `false`        | Whether it is open. Two-way.                                                               |
| `[(position)]`  | centred        | `{ x, y }` of its top-left corner, in pixels from the viewport's. Two-way.                 |
| `[(size)]`      | `360` by `280` | `{ width, height }` in pixels. Two-way.                                                    |
| `[(stage)]`     | `'default'`    | `'default'`, `'minimized'`, down to its title bar, or `'maximized'`, filling the viewport. |
| `minSize`       | `200` by `120` | The smallest it resizes to.                                                                |
| `maxSize`       | the viewport   | The largest it resizes to.                                                                 |
| `draggable`     | `true`         | Moves by its title bar.                                                                    |
| `resizable`     | `true`         | Resizes from its edges and corners.                                                        |
| `minimizable`   | `true`         | Draws the minimize button.                                                                 |
| `maximizable`   | `true`         | Draws the maximize button, and lets a double click on the title bar maximize.              |
| `closeOnEscape` | `false`        | Escape closes it while focus is inside.                                                    |
| `restoreFocus`  | `true`         | On close, focus goes back to where it was before opening.                                  |
| `data`          | —              | The template's `$implicit`.                                                                |
| `panelClass`    | —              | Classes on the pane.                                                                       |
| `(opened)`      | —              | Emits once it has entered. Not if it closed before then.                                   |
| `(closed)`      | —              | Emits once it has closed.                                                                  |

`show()`, `close()` and `toggle()` do from code what `open` does, and `ref()` is the open panel's ref, or `null`. The template also gets the ref as `floatingPanelRef`.

`[floatingPanelTriggerFor]` on a button toggles the panel, and carries `aria-haspopup`, `aria-expanded` and `aria-controls`.

`position`, `size` and `stage` are two-way, so a panel's place can be kept between visits:

```html
<durusu-floating-panel label="Notes" [(position)]="place" [(size)]="extent" [(stage)]="stage">
```

The defaults come from `provideFloatingPanelConfig()`:

```ts
provideFloatingPanelConfig({ size: { width: 320, height: 240 }, closeOnEscape: true })
```

## Keyboard

With focus on the panel itself, which is where it starts:

| Key                 | Does                                               |
| ------------------- | -------------------------------------------------- |
| Arrow keys          | Move the panel 10 pixels. With Shift, 50.          |
| Alt + arrow keys    | Resize it from its bottom-end corner, by the same. |
| Tab                 | Goes into the title bar's buttons and the content. |
| Escape while moving | Puts a drag or a resize back where it started.     |
| Escape              | Closes, with `closeOnEscape`.                      |

The title bar's buttons are named by `provideFloatingPanelLabels()`:

```ts
provideFloatingPanelLabels({
  minimize: 'Réduire',
  maximize: 'Agrandir',
  restore: 'Restaurer',
  close: 'Fermer'
})
```

## Theming

```scss
@use '@durusu/ui' as durusu;

.notes-panel {
  @include durusu.floating-panel-overrides(
    (
      header-background-color: var(--durusu-sys-color-primary-container),
      padding: 12px
    )
  );
}
```

The tokens are listed in [TOKENS.md](./TOKENS.md). Reduced motion drops the entrance.

## When to use something else

- A task that should stop the page: a dialog.
- A question before something that can't be undone: an alert dialog (`@durusu/ui/alert-dialog`).
- Something tied to one control, gone at the next click outside: a popover.
- A panel fixed to an edge of the screen: a drawer, or a pane of a splitter.
