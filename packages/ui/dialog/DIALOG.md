# Durusu UI — Dialog

A dialog opens a window over the page for a short task with a clear end, such as editing a profile or copying a share link. Until the person saves or cancels, focus stays inside it and the page behind can't be used. A dialog opens three ways: written in the template as `<durusu-dialog [(open)]>`, from code with `DialogService`, from a component or a template, or as a request for a line of text, with `prompt()`. Escape or a click on the scrim dismisses it, and `ref.closed` resolves with the result.

To confirm something destructive, reach for an alert dialog (`@durusu/ui/alert-dialog`), which a click outside won't dismiss. A long form or a set of filters fits better in a drawer (`@durusu/ui/drawer`) that slides in from the edge of the screen. A window that stays open beside the work is a floating panel (`@durusu/ui/floating-panel`).

A dialog is as wide as its content, or as wide as its `width`, always inside the viewport. It fills the screen where asked, as on a phone, and can be moved by its header and maximized.

```ts
const name = await this.dialogs.open<string, Profile>(RenameProfileDialog, {
  data: this.profile
}).closed;
if (name) this.rename(name);
```

```html
<!-- RenameProfileDialog -->
<h2 dialogTitle>Rename profile</h2>
<div dialogContent>
  <durusu-field>
    <label fieldLabel>Name</label>
    <input durusuInput dialogInitialFocus [(ngModel)]="name" />
  </durusu-field>
</div>
<div dialogActions>
  <button durusuButton="text" dialogClose>Cancel</button>
  <button durusuButton [dialogClose]="name">Save name</button>
</div>
```

```ts
import { DialogRef, DialogService, injectDialogData } from '@durusu/ui/dialog';
```

## Anatomy

| Part    | Notes                                                                                                                           |
| ------- | ------------------------------------------------------------------------------------------------------------------------------- |
| scrim   | Covers the page, tinted. It fades with the dialog.                                                                              |
| surface | The panel, on `surface-overlay` at `elevation-5`, ringed by `on-surface` at 7% (12% in dark mode).                              |
| title   | `dialogTitle`. It names the dialog: a question or a noun phrase.                                                                |
| content | `dialogContent`. It scrolls when tall, and a rule parts it from the title and the actions while it does.                        |
| actions | `dialogActions`. One to three buttons, end-aligned. The one that goes ahead comes last.                                         |
| footer  | Optional: `dialogFooter`, the row at the foot, for the actions beside other controls.                                           |
| close   | An icon button at the top-end corner, which `showCloseButton: false` leaves out, or your own `dialogClose` in a `dialogHeader`. |

## In the template

`<durusu-dialog>` holds its content in an `<ng-template>` and shows it while `open` is true. Closing it any way, a button, Escape or the scrim, sets `open` back to `false` and emits `closed` with the result.

```html
<button durusuButton="outlined" [dialogTriggerFor]="rename">Rename</button>

<durusu-dialog #rename="durusuDialog" [(open)]="renaming" width="24rem" [data]="file.name"
               (closed)="save($event)">
  <ng-template let-name let-ref="dialogRef">
    <h2 dialogTitle>Rename {{ name }}</h2>
    …
    <div dialogActions>
      <button durusuButton="text" dialogClose>Cancel</button>
      <button durusuButton [dialogClose]="draft.value">Rename</button>
    </div>
  </ng-template>
</durusu-dialog>
```

| Member                     | Notes                                                                                                                                                                                                                                                                                                    |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `[(open)]`                 | Whether it is open. Two-way.                                                                                                                                                                                                                                                                             |
| `data`                     | The template's `$implicit`, and what `injectDialogData()` returns.                                                                                                                                                                                                                                       |
| every option               | `fullscreen`, `showCloseButton`, `closeLabel`, `draggable`, `maximized`, `role`, `modal`, `position`, `autoFocus`, `restoreFocus`, `canDismiss`, `closeOnBackdropClick`, `width`, `height`, `maxWidth`, `maxHeight`, `panelClass`, `backdropClass`, `aria-label`, `aria-labelledby`, `aria-describedby`. |
| `(opened)`                 | Once it has entered. Not if it closed before then.                                                                                                                                                                                                                                                       |
| `(closed)`                 | The result, once closed. `undefined` for Escape and the scrim.                                                                                                                                                                                                                                           |
| `show()`, `close(result?)` | Open it, as setting `open` does, and close it, as a `dialogClose` button does.                                                                                                                                                                                                                           |
| `ref()`                    | The open dialog's ref, or `null`.                                                                                                                                                                                                                                                                        |

The inputs are read as it opens, so one changed while it is open applies the next time. The content resolves this element's providers, as `open()` with this element's injector would. Destroyed while open, it closes and emits nothing.

`[dialogTriggerFor]` opens it on click, and carries `aria-haspopup="dialog"`, `aria-expanded`, and `aria-controls` naming the dialog while it is open. It opens a component or a template too, through the service, with `[dialogTriggerOptions]`, emits `(dialogOpened)` once it has entered, and the result as `(dialogClosed)`. Its `exportAs` is `dialogTrigger`, and `open()` opens it from code.

## Prompt

A promise for a line of text, in a dialog as wide as the `message-width` token, its title naming it.

```ts
const name = await this.dialogs.prompt({
  title: 'New folder',
  label: 'Name',
  value: 'Untitled folder',
  confirmLabel: 'Create folder',
  required: true,
  validate: (value) => (value.includes('/') ? 'A name cannot hold a slash.' : null)
});
```

It resolves with the text, or `null` for Cancel, Escape and the scrim. Focus starts in the field, and Enter in the field goes ahead once the text is valid.

`prompt()` takes `title`, an optional `message` over the field, `label`, `value`, `placeholder`, `hint`, `type` (`text`, `email`, `url`, `tel`, `password` or `search`), `required`, and `validate`, which returns an error to show or `null`. Its `confirmLabel` repeats the title's verb ("Create folder"), never "OK", and `cancelLabel` is optional. Every dialog option applies as well. The words the options leave out come from `provideDialogLabels()`:

```ts
provideDialogLabels({ cancel: 'Annuler', maximize: 'Agrandir', required: 'Saisissez une valeur.' })
```

A question with no field, such as "Delete the project?", is an alert dialog: `AlertDialogService` asks it with `confirm()` and `alert()`.

## Opening

`open<Result, Data>(content, options?)` takes a component or a `TemplateRef` and returns a `DialogRef<Result>`.

- A **component** reads the data with `injectDialogData()` and injects `DialogRef`:

  ```ts
  export class RenameFile {
    readonly name = injectDialogData<string>();
    readonly ref = inject<DialogRef<string>>(DialogRef);
  }
  ```

- A **template** gets the data as `$implicit` and the ref as `dialogRef`: `<ng-template #rename let-name let-ref="dialogRef">`.

The content resolves dependencies from the root injector, unless `options.injector` names another. Pass the caller's `inject(Injector)` to reach its providers, its `provideDialogConfig()` defaults and its text direction.

`closeAll()` closes every open dialog. To close drawers too, as on signing out, call `closeAll()` on `ModalService` from `@durusu/base/modal`.

The dialog is one surface of the modal engine in `@durusu/base/modal`. The drawer (`@durusu/ui/drawer`) is another. They share the ref, the data and the content parts, so one content component opens in either.

## The ref

| Member           | Notes                                                                                                                            |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `closed`         | Resolves with the result after the exit. Escape, the scrim and `dismiss()` resolve `undefined`.                                  |
| `opened`         | Resolves once the entrance has finished, for work that needs the final layout. It never settles for a dialog closed before then. |
| `state`          | A signal: `'opening'`, `'open'` from the start of the entrance, `'closing'`, then `'closed'`.                                    |
| `close(result?)` | Closes. It never asks `canDismiss`, and later calls are ignored.                                                                 |
| `dismiss()`      | Closes with no result if `canDismiss` allows, as Escape and the scrim do. For a Cancel button that should ask the same question. |
| `canDismiss`     | `boolean`, or a function returning `boolean` or `Promise<boolean>`, read at each attempt.                                        |
| `id`             | The dialog element's ID.                                                                                                         |

`canDismiss: false` marks a dialog that requires a choice, such as one that is saving. A function covers the "discard your changes?" case: it can show the question inside the dialog and resolve with the answer. Attempts made while it decides join it. A guard that rejects, or answers anything but `true`, keeps the dialog open. The content may change `canDismiss` at any time.

A dialog that refuses at once, as `canDismiss: false` does, pulses on the scrim click or the Escape it refused, so that the user sees the press land. The pulse is the `refuse-scale` and `refuse-duration` tokens, and reduced motion drops it. A guard that asks shows its own question instead.

## Content parts

| Part                 | Notes                                                                                                                |
| -------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `dialogHeader`       | A row for the title and the controls beside it, such as a close button. The title takes the room left.               |
| `dialogTitle`        | The heading. It names the dialog.                                                                                    |
| `dialogContent`      | The body, the part that scrolls. It describes an `alertdialog`. `flush` drops its padding, its scroll and its rules. |
| `dialogFooter`       | The row at the foot, such as a checkbox at its start and `dialogActions` at its end.                                 |
| `dialogActions`      | The button row. `align`: `start`, `center` or `end` (default).                                                       |
| `[dialogClose]="v"`  | Closes with `v`, or with `undefined` as a bare attribute. It sets `type="button"`, so it never submits a form.       |
| `dialogInitialFocus` | Takes focus on open in place of the first tabbable element. Ignored if it can't take focus.                          |
| `dialogMaximize`     | On a button: maximizes and restores. Dialog only, so a drawer hides it.                                              |

A dialog lays out as a column: the title, the content and the actions, with only the content scrolling. An element that wraps the content, such as a content component's host or a `<form>`, steps out of layout (`display: contents`), so the column holds through it. A header row that holds the title and a close button keeps its box: use `dialogHeader` for it.

A `flush` content drops its padding and its scroll, and stacks its children in a column, so that one of them stays put while another scrolls, such as a search field over a list. The list then scrolls itself, and the rules that part scrolling content from the title and the actions are not drawn.

```html
<h2 dialogTitle>Invite people</h2>
<div dialogContent flush>
  <input type="search" aria-label="Search people" />
  <ul class="people">…</ul> <!-- flex: 1; min-height: 0; overflow: auto -->
</div>
<div dialogFooter>
  <label><input type="checkbox" checked /> Notify them</label>
  <div dialogActions>
    <button durusuButton="text" dialogClose>Cancel</button>
    <button durusuButton [dialogClose]="true">Invite people</button>
  </div>
</div>
```

### Custom headers and footers

`dialogHeader` and `dialogFooter` are rows of your own: they take any content, such as an icon, a subtitle under the title or a note beside the actions, and any style. The title can sit in a wrapper of yours inside the header.

The title's capitals and the action buttons sit the `padding` token from the surface's edges, on every side. The header is a row as tall as an icon button, and hangs half the padding into the space above it, so that its buttons sit half the padding from the top and the end, and their icons the whole padding. A header taller than that row, such as one with a subtitle, sets its own `margin-block`.

For a band of colour that reaches the dialog's edge, take the row over the surface's padding with a negative margin of the `padding` token. The surface clips it to its corners. The title and a text icon button take their colours from tokens, which the row can set:

```scss
.banner {
    --duc-dialog-title-text-color: var(--durusu-sys-on-primary);
    --duc-button-text-text-color: var(--durusu-sys-on-primary);
    margin-block: calc(-1 * var(--duc-dialog-padding, 24px)) 0;
    padding-block: 0.75rem;
    background: var(--durusu-sys-primary);
    color: var(--durusu-sys-on-primary);
}
```

```html
<div dialogHeader class="banner">
  <h2 dialogTitle>Upgrade to Team</h2>
  <button durusuIconButton dialogClose aria-label="Close"><durusu-icon name="close" /></button>
</div>
```

A footer bar does the same at the foot, with `margin-block-end`.

### The close button

A dialog draws a medium text button with a close icon at its top-end corner, in `close-icon-color`, the same button a drawer draws. It closes as Escape does, asking `canDismiss` first, and is named by `closeLabel`, or by the labels' `close` when that is unset. The title and the header keep clear of it. It comes last in the tab order, so that focus starts in the content.

It steps aside while the content puts its own `dialogClose` in its `dialogHeader`, so that a dialog never shows two. A dialog opened with `canDismiss: false` draws none, since only its actions close it, and neither does `prompt()`, which its buttons answer. `showCloseButton: false` leaves it out of one dialog, or of every dialog through `provideDialogConfig()`.

## Options

`open()` options are layered over `provideDialogConfig()` defaults. An `undefined` option keeps the default.

| Option                                        | Default                  | Notes                                                                                                                                                                             |
| --------------------------------------------- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `role`                                        | `'dialog'`               | `'alertdialog'` for an urgent message. An alert dialog sets it.                                                                                                                   |
| `modal`                                       | `true`                   | `false` opens it beside the page, with no scrim. See [Without a scrim](#without-a-scrim).                                                                                         |
| `position`                                    | `'center'`               | A point of the viewport, such as `'top-center'` or `'center-end'`, kept the theme's `viewport-margin` from its edges; or offsets, such as `{ top: '12vh' }`.                      |
| `autoFocus`                                   | `'first-tabbable'`       | Where focus goes as the dialog enters. `'first-tabbable'` prefers the element marked `dialogInitialFocus`. The others are `'dialog'` and `false`.                                 |
| `restoreFocus`                                | `true`                   | On close, focus goes back to where it was before opening, if it would otherwise be stranded. Focus that was in a menu or popover since closed goes to the control that opened it. |
| `closeOnNavigation`                           | `true`                   | Closes as the user goes back or forward, or a router goes to another path. A change of the query or the fragment alone leaves it open.                                            |
| `panelClass` / `backdropClass`                | —                        | Classes on the pane or the scrim.                                                                                                                                                 |
| `data`                                        | —                        | What `injectDialogData()` returns.                                                                                                                                                |
| `injector`                                    | root                     |                                                                                                                                                                                   |
| `canDismiss`                                  | `true`                   |                                                                                                                                                                                   |
| `closeOnBackdropClick`                        | `true`                   | A click on the scrim dismisses. `false` refuses it, and Escape still closes.                                                                                                      |
| `fullscreen`                                  | `false`                  | Fill the screen: `true`, `false`, or `'auto'`, where `fullscreenMedia` holds, followed as the screen changes.                                                                     |
| `fullscreenMedia`                             | `'(max-width: 37.49em)'` | Where `'auto'` fills the screen.                                                                                                                                                  |
| `showCloseButton`                             | `true`                   | Draws a close button at the top-end corner. See [The close button](#the-close-button).                                                                                            |
| `closeLabel`                                  | labels' `close`          | The close button's accessible name.                                                                                                                                               |
| `draggable`                                   | `false`                  | Moves when its header, or its title, is dragged, and stays in the viewport.                                                                                                       |
| `maximized`                                   | `false`                  | Opens maximized, as a `dialogMaximize` button sets it.                                                                                                                            |
| `enterDuration` / `exitDuration`              | tokens                   | How long this dialog and its scrim take to enter and to exit. See [Durations](#durations).                                                                                        |
| `width` / `height` / `maxWidth` / `maxHeight` | tokens                   | Pane sizes as CSS lengths. A `width` is kept inside the viewport; unset, the content's width, up to the `max-width` token.                                                        |
| `ariaLabel`                                   | —                        | Names a dialog that has no visible title. It wins over the title.                                                                                                                 |
| `ariaLabelledby` / `ariaDescribedby`          | title / content          | When something other than the parts names or describes the dialog.                                                                                                                |

`role`, `modal`, `position`, `autoFocus`, `restoreFocus`, `closeOnNavigation`, `panelClass`, `backdropClass`, `fullscreen`, `fullscreenMedia`, `showCloseButton` and `draggable` can also be set as defaults through `provideDialogConfig()`:

```ts
provideDialogConfig({ fullscreen: 'auto' }) // every dialog fills a phone's screen
```

## Full screen, moving and maximizing

`fullscreen: 'auto'` suits a form or a list on a phone. A short question reads better as a small dialog, so `prompt()` keeps `false` unless told. Filling the screen, the dialog drops its corners and its edge, and the content still scrolls between the title and the actions.

`draggable` makes the header the handle, or the title where there is no header. A press on a button, a link or a field in it stays theirs. The dialog stays in the viewport as it moves and as the window shrinks. Moving is a
convenience for the pointer: nothing in a dialog depends on where it sits, so there is no keyboard equivalent to provide.

`dialogMaximize` on a header button fills the viewport and gives back the size and place the dialog had. It is a toggle, `aria-pressed` while maximized, named by the labels' `maximize` unless it has an `aria-label`, and it draws its own icon when left empty. It goes on any button, a `durusuIconButton` too. Content of your own can follow its state through `pressed`, with `#maximize="dialogMaximize"`. With one, a double-click on the header does the
same. It is hidden while the dialog fills the screen anyway, and a full-screen dialog neither drags nor maximizes.

```html
<div dialogHeader>
  <h2 dialogTitle>Inspector</h2>
  <button durusuIconButton color="neutral" dialogMaximize></button>
  <button durusuIconButton color="neutral" dialogClose aria-label="Close">
    <durusu-icon name="close" />
  </button>
</div>
```

## Accessibility

The dialog carries its role and `aria-modal="true"`, and it is named by its title. Everything outside the overlay becomes inert, except live regions, so neither the keyboard nor a screen reader's virtual cursor can reach the page
behind. Overlays already open beneath it, such as a menu, go inert with the page, and those opened from the dialog stay live. Pressing the scrim leaves focus where it is, so a dialog that refuses to close keeps it. Only a click that starts and ends on the scrim dismisses: selecting text in a field and letting go over the scrim keeps the dialog.

Focus moves in as the entrance starts, without scrolling, so keys typed during it reach the dialog. It goes to the first focusable element, or to the element marked `dialogInitialFocus`. The directive stands in for the native `autofocus` attribute, which is applied only on page load and is flagged by accessibility linters. Tab wraps inside the dialog, and focus goes back to the trigger on close, without scrolling the page. A key still held from opening it presses nothing inside. When the action takes the trigger away or disables it, as deleting a row does, say where focus goes once `closed` resolves.

Escape dismisses only the topmost overlay, so a menu opened inside a dialog closes before the dialog does. Escape is ignored with a modifier key held, or when the content has already handled it.

In a viewport too short for the content to scroll between the title and the
actions, as at 400% zoom, the whole dialog scrolls.

As the exit starts, the page is in reach again: a click or a key during the exit reaches the page, or the dialog beneath, and a trigger opens its dialog again. The page stays still until the dialog has gone, so nothing shifts under
it.

Do not open a dialog from a dialog. If one is opened anyway, only the top one is interactive, and the page stays still until the last one closes. The scrim under it fades out, so the page is dimmed once, and fades back as the top one leaves.

## Without a scrim

`modal: false` opens a dialog beside the page rather than over it, as a find panel or an inspector that stays open while the page is used. It has no scrim, the page stays in reach and scrolls, and Tab can leave it. It keeps its role,
without `aria-modal`, and focus still moves in as it opens and goes back when it closes. Escape closes it only while focus is inside, since the page's keys are its own. Pair it with `draggable` and a `position`, so it doesn't sit over
what the user is working on.

```ts
this.dialogs.open(FindPanel, { modal: false, draggable: true, position: 'top-end' });
```

## Motion

- **Opening:** the dialog zooms in from 95% as it fades in, over 250ms. The zoom runs on `easing-enter`, and the fade on `easing-enter`, so that it is mostly opaque early and the zoom is what shows.
- **Closing:** it zooms out to 95% as it fades out, over 200ms. The zoom and the fade both run on `easing-exit`.

The scrim fades linearly with the dialog, on the same durations, and neither takes pointer input on the way out. With reduced motion, the dialog and the scrim still fade, without the zoom. With motion disabled, the dialog appears and leaves at once.

The fade and the zoom run on two elements: the dialog element fades, and the surface inside it scales. Neither animates both properties. A dialog centred on a fraction of a pixel, as when the room around it is an odd number of pixels, is offset onto whole pixels, so that it is drawn in the same place while it zooms and once it rests. At rest nothing is transformed, so the text is sharp and fixed-position content inside the dialog positions against the viewport. The scales, the durations and the easings are tokens.

### Durations

`enterDuration` and `exitDuration` set how long one dialog and its scrim take to enter and to exit, as a CSS time or a number of milliseconds. `0` shows or removes the dialog at once.

```ts
dialogs.open(ReleaseNotes, { enterDuration: '400ms', exitDuration: 150 });
```

```html
<durusu-dialog [(open)]="open" enterDuration="400ms" exitDuration="150ms">…</durusu-dialog>
```

Without them a dialog takes the `enter-duration` and `exit-duration` tokens, which `dialog-overrides()` sets for every dialog, or for the dialogs under a `panelClass`. The dialog's phases follow the durations that run: `opened` resolves when the entrance ends and `closed` when the exit ends, however long they take.

## Theming

The scrim is the system `scrim` colour, with no filter. Set `scrim-filter` to `blur(4px)` to blur the page through it.

The dialog renders in a body-level overlay, outside any component's styles. Theme it at the root, or under a `panelClass`:

```css
.compact-dialog {
  --duc-dialog-padding: 16px;
}
```

You can also use `dialog-overrides()` from `@durusu/ui`, which fails the build an unknown token name:

```scss
@use '@durusu/ui' as durusu;

:root {
  @include durusu.dialog-overrides((border-radius: var(--durusu-sys-radius-xl)));
}
```

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

The widths, the token ones and a `width` given to a dialog, shrink to keep `viewport-margin` from the screen's edges, so a dialog fits a phone without a breakpoint.
