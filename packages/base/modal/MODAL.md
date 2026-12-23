# Durusu Base — Modal

`@durusu/base/modal` is the engine under every modal surface, such as a dialog or a drawer. It
opens content in an overlay panel over a page that is out of reach, traps focus, moves it in as the entrance starts and back when the modal leaves, dismisses on Escape and the backdrop, and resolves the ref. It owns no styles: a surface brings its container, its panel and its motion.

`@durusu/ui/dialog` and `@durusu/ui/drawer` are surfaces over it, and neither
imports the other.

```ts
import { injectModalData, ModalRef, ModalService } from '@durusu/base/modal';
```

## Opening

`ModalService.open<Result>(content, surface, options)` takes a component or a
`TemplateRef`, and returns a `ModalRef<Result>`.

- A **component** reads the data with `injectModalData()` and injects
  `ModalRef`:

  ```ts
  export class RenameFile {
    readonly name = injectModalData<string>();
    readonly ref = inject<ModalRef<string>>(ModalRef);
  }
  ```

- A **template** gets the data as `$implicit` and the ref under the key its
  surface names, `_refKey`: `drawerRef` in a drawer,
  `<ng-template #rename let-name let-ref="drawerRef">`.

`closeAll()` closes every open modal on every surface, as on signing out.

## A surface

A surface is a `ModalSurface`:

| Member               | Notes                                                                                |
| -------------------- | ------------------------------------------------------------------------------------ |
| `name`               | Prefix of each modal's ID, such as `duc-drawer`.                                     |
| `container`          | A component extending `ModalContainer`.                                              |
| `animated`           | Selector, inside the container, of the element whose transition ends each phase.     |
| `pane`               | The panel's config, such as `modalPanel()` or `drawerPanel(edge)`.                   |
| `animationsDisabled` | Optional. Read at each phase; `true` ends it at once. Defaults to the page's motion. |

The container renders the content in its own template, and provides itself as
`ModalContainer` so that the content slots find it:

```ts
@Component({
  selector: 'my-sheet-container',
  imports: [NgComponentOutlet, NgTemplateOutlet],
  template: `
    <div class="my-sheet__surface">
      @if (_template(); as template) {
        <ng-container
          [ngTemplateOutlet]="template"
          [ngTemplateOutletContext]="_context()"
          [ngTemplateOutletInjector]="_injector"
        />
      } @else if (_component(); as component) {
        <ng-container [ngComponentOutlet]="component" />
      }
    </div>
  `,
  providers: [
    {
      provide: ModalContainer,
      useExisting: forwardRef(() => MySheetContainer)
    }
  ],
  host: {
    class: 'my-sheet',
    '[class.my-sheet--open]': 'phase() === "open"',
    '[class.my-sheet--closing]': 'phase() === "closing"'
  }
})
export class MySheetContainer extends ModalContainer {
  readonly _block = 'my-sheet';
  readonly _refKey = 'sheetRef';
}
```

Keep the resting classes static on the host, as `class` does here, so that the
entrance starts from the hidden state. Classes that depend on the settings, such
as the edge a drawer slides from, come from `inject(MODAL_SETTINGS)` in the
constructor: the overlay reads layout as it attaches, before the `settings`
input is set. Style the surface through its own host, not the overlay's pane or
backdrop, which keep the overlay's classes and the caller's. Declare the exit transition on the base
state and the entrance on `--open`.

`_block` names the BEM block the content slots class themselves under:
`my-sheet__title`, `my-sheet__content`, `my-sheet__actions`. `_refKey` names
the template context's key for the ref, so a template writes
`let-ref="sheetRef"`. `ModalContext<Data, Result, 'sheetRef'>` types it.

## Options

| Option                                             | Notes                                                                                                      |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `role`                                             | `'dialog'`, or `'alertdialog'` for urgent or destructive confirmations.                                    |
| `modal`                                            | `true` by default. `false` for a surface beside a page that stays in use (see below).                      |
| `autoFocus`                                        | `'first-tabbable'`, `'dialog'` or `false`.                                                                 |
| `restoreFocus`                                     | Whether focus goes back on close, when it would otherwise be stranded.                                     |
| `canDismiss`                                       | Asked at each Escape or backdrop click. It may answer with a promise.                                      |
| `closeOnBackdropClick`                             | `false` refuses a backdrop click, while Escape still dismisses.                                            |
| `data`                                             | What `injectModalData()` returns, and a template's `$implicit`.                                            |
| `injector`                                         | Parent of the content's injector. The panel takes the direction of its element, or of the focused element. |
| `ariaLabel` / `ariaLabelledBy` / `ariaDescribedBy` | Override the title, and for an `alertdialog` the body, as the name and the description.                    |

A surface that is not modal, such as a drawer with `modal: false`, is a
complementary region named by its title, rather than a dialog: it has no
`aria-modal`, no focus trap, and Escape closes it only while focus is inside.
Its panel config leaves the page reachable, with `modal: false` and no
backdrop.

A guard that answers with a promise is asked once while it decides; further
attempts wait for its answer. A guard that fails keeps the modal open, since
losing the user's work is worse.

## The ref

| Member           | Notes                                                                                    |
| ---------------- | ---------------------------------------------------------------------------------------- |
| `closed`         | Resolves with the result after the exit.                                                 |
| `opened`         | Resolves once the entrance has finished. Never settles for a modal closed before then.   |
| `state`          | A signal: `'opening'`, `'open'` from the start of the entrance, `'closing'`, `'closed'`. |
| `close(result?)` | Closes. Never asks `canDismiss`, and calls after the first are ignored.                  |
| `dismiss()`      | Closes with no result if `canDismiss` allows, as Escape and the backdrop do.             |
| `canDismiss`     | Read at each attempt; the content may change it.                                         |
| `id`             | ID of the modal element.                                                                 |

The page is in reach again as the exit starts, so that a click or a key during it reaches the page
or the modal beneath. The backdrop fades with the surface, and the page's scroll stays locked until
the modal has gone, so that nothing shifts under it.

## Content slots

The slots are abstract directives with no selector. Each surface names them
after itself, as a slot takes its component's name: the drawer declares
`[drawerTitle]` and the rest, the dialog `[dialogTitle]`.

| Slot                | Drawer's selector    | What it does                                                                                                                                                                 |
| ------------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ModalHeader`       | `drawerHeader`       | The row at the top, for the title and the controls beside it.                                                                                                                |
| `ModalTitle`        | `drawerTitle`        | Names the modal.                                                                                                                                                             |
| `ModalContent`      | `drawerContent`      | The body, which scrolls. It describes an `alertdialog`. `flush` makes it a column with no padding and no scroll of its own, for children that lay out and scroll themselves. |
| `ModalFooter`       | `drawerFooter`       | The row at the foot, for a user card, a summary or the actions.                                                                                                              |
| `ModalActions`      | `drawerActions`      | The row of buttons; `align` is `'start'`, `'center'` or `'end'`.                                                                                                             |
| `ModalClose`        | `drawerClose`        | Closes with the bound value, or `undefined` as a bare attribute. One in the header takes the place of a close button the surface draws.                                      |
| `ModalInitialFocus` | `drawerInitialFocus` | Takes focus at open, in place of the first tabbable element.                                                                                                                 |

A surface declares each slot as a subclass under its own selector. It inherits
the host bindings, the inputs and the behaviour:

```ts
@Directive({ selector: '[drawerTitle]' })
export class DrawerTitle extends ModalTitle {}

// The header provides itself as `ModalHeader`, so that a close slot inside it finds it.
@Directive({
  selector: '[drawerHeader]',
  providers: [{ provide: ModalHeader, useExisting: forwardRef(() => DrawerHeader) }]
})
export class DrawerHeader extends ModalHeader {}

// The close slot declares its input under its own name, and returns it from `_result()`.
@Directive({ selector: '[drawerClose]' })
export class DrawerClose extends ModalClose {
  readonly drawerClose = input<unknown, unknown>(undefined, { transform: modalCloseResult });
  protected _result(): unknown {
    return this.drawerClose();
  }
}
```

The slots find the surface they render in through `ModalContainer`, so any
surface's slots work in any surface: content written with the drawer's slots
also opens in a dialog.

A modal's regions are the header, the content and the footer. The title names
the modal from inside the header, or on its own. The actions are a row of
buttons, on their own at the foot or inside the footer beside other content.
The slots carry no styles: each classes itself under the surface's block, as
`<block>__footer` or `<block>__content--flush`, and the surface styles it.

A surface that draws a close button of its own reads `_headerCloses()` on its
container: the number of close slots in this modal's header. It leaves its
button out while there is one, so the header never shows two. A close slot is
`type="button"`, so it never submits a form.

## Focus

Focus moves in as the entrance starts, without scrolling, so keys typed during
the entrance reach the modal. When the modal leaves and focus would be
stranded in it, focus goes back to the element focused at open. If that was in
a menu or popover that has since closed, it goes to the control that opened
it, outward; failing those, to the modal now on top. Focus the user moved
elsewhere, such as to a modal above or a toast's action, is left where it is.
