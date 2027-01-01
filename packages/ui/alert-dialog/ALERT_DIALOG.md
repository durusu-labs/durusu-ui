# Durusu UI — Alert dialog

An alert dialog stops the page to ask one question before something that can't be undone, such as deleting an account or leaving with unsaved changes. A click outside doesn't dismiss it, so the answer is always Cancel or the action, chosen on purpose. When people have fields to fill in or options to pick, use a dialog (`@durusu/ui/dialog`). A message that needs no answer belongs in an alert on the page (`@durusu/ui/alert`).

It opens three ways: as a promise from `AlertDialogService`, with `confirm()` and `alert()`; written in the template as `<durusu-alert-dialog [(open)]>`; or from code with your own content, with `open()`.

```ts
import {
  AlertDialogModule,
  AlertDialogService,
  provideAlertDialogLabels
} from '@durusu/ui/alert-dialog';
```

```ts
const deleted = await this.alerts.confirm({
  title: 'Delete the project?',
  message: 'Its 12 boards go with it. This cannot be undone.',
  confirmLabel: 'Delete project',
  destructive: true
});
if (deleted) this.remove();
```

## How it behaves

- It has the role `alertdialog`, named by its title and described by its description, so a screen reader reads the question as it opens.
- It is always modal: the page behind goes inert and does not scroll, and Tab stays inside.
- A click on the scrim is refused, and the dialog pulses to say so.
- Escape cancels, as the Cancel button does. `canDismiss: false` refuses that too, for a question that has no Cancel.
- Focus starts on Cancel, the answer that loses nothing. Mark another element with `alertDialogInitialFocus` to start there.
- It draws no close button, and it neither moves, maximizes nor fills the screen: it is a short question in a small window.
- Focus goes back to where it was on close.

It is drawn on the dialog's surface, so the dialog's tokens style it, and `dialog-overrides()` restyles both. The pane also carries `duc-alert-dialog-pane`, to restyle alert dialogs alone.

## Confirm and alert

| Method      | Resolves with                                    | Notes                                                    |
| ----------- | ------------------------------------------------ | -------------------------------------------------------- |
| `confirm()` | `true` for the action, `false` for Cancel/Escape | A question with two answers.                             |
| `alert()`   | nothing, once acknowledged                       | A message that must be read before going on. One button. |

`confirm()` takes `title`, an optional `message`, `confirmLabel` and an optional `cancelLabel`. The `confirmLabel` repeats the title's verb ("Delete project"), never "OK" or "Yes". `destructive: true` draws the action in the
danger colour and starts focus on Cancel. Without it, focus starts on the action, so Enter goes ahead.

`alert()` takes `title`, an optional `message` and an optional `okLabel`.

```ts
await this.alerts.alert({
  title: 'Your session has ended',
  message: 'Sign in again to carry on where you left off.',
  okLabel: 'Sign in'
});
```

The words the options leave out come from `provideAlertDialogLabels()`:

```ts
provideAlertDialogLabels({ ok: 'D’accord', cancel: 'Annuler' })
```

## In the template

`<durusu-alert-dialog>` holds its content in an `<ng-template>` and shows it while `open` is true. An answer sets `open` back to `false` and emits `closed` with the result.

```html
<button durusuButton color="danger" [alertDialogTriggerFor]="remove">Delete account</button>

<durusu-alert-dialog #remove (closed)="$event && deleteAccount()">
  <ng-template>
    <h2 alertDialogTitle>Delete your account?</h2>
    <p alertDialogDescription>Your boards and files are removed for good.</p>
    <div alertDialogActions>
      <button durusuButton="text" alertDialogCancel>Cancel</button>
      <button durusuButton color="danger" alertDialogAction>Delete account</button>
    </div>
  </ng-template>
</durusu-alert-dialog>
```

| Member                     | Notes                                                                                                                            |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `[(open)]`                 | Whether it is open. Two-way.                                                                                                     |
| `data`                     | The template's `$implicit`.                                                                                                      |
| options                    | `canDismiss`, `position`, `width`, `restoreFocus`, `panelClass`, `backdropClass`, `enterDuration`, `exitDuration`, `aria-label`. |
| `(opened)`                 | Once it has entered. Not if it closed before then.                                                                               |
| `(closed)`                 | The result, once closed: `false` for Cancel, `undefined` for Escape, and the action's value.                                     |
| `show()`, `close(result?)` | Open it, as setting `open` does, and close it, as an action does.                                                                |
| `ref()`                    | The open alert dialog's ref, or `null`.                                                                                          |

`[alertDialogTriggerFor]` on a button opens it, and carries `aria-haspopup` and `aria-expanded`.

## Parts

| Part                      | Notes                                                                                    |
| ------------------------- | ---------------------------------------------------------------------------------------- |
| `alertDialogTitle`        | The question. It names the alert dialog. Put it on a heading.                            |
| `alertDialogDescription`  | What happens next, in a sentence or two. It describes the alert dialog.                  |
| `alertDialogActions`      | The row of answers, end-aligned. The action comes last.                                  |
| `alertDialogCancel`       | The answer that loses nothing. It closes with `false`, and takes the first focus.        |
| `alertDialogAction`       | Goes ahead. It closes with `true`, or with its value: `[alertDialogAction]="'discard'"`. |
| `alertDialogInitialFocus` | Starts focus here instead of on Cancel.                                                  |

A question can have more than two answers, each an `alertDialogAction` with its own value:

```html
<div alertDialogActions>
  <button durusuButton="text" alertDialogCancel>Keep editing</button>
  <button durusuButton="text" [alertDialogAction]="'discard'">Discard</button>
  <button durusuButton [alertDialogAction]="'save'">Save and leave</button>
</div>
```

## From code, with your own content

`AlertDialogService.open<Result, Data>(content, options?)` takes a component or a `TemplateRef` built from the parts, and returns the dialog's `DialogRef`. A component reads its data with `injectDialogData()`.

```ts
const ref = this.alerts.open<'save' | 'discard'>(UnsavedChangesQuestion, { data: this.draft });
const answer = await ref.closed;
```

| Option                           | Default         | Notes                                                              |
| -------------------------------- | --------------- | ------------------------------------------------------------------ |
| `data`                           | —               | What `injectDialogData()` returns.                                 |
| `injector`                       | root            |                                                                    |
| `canDismiss`                     | `true`          | `false`, or a function, refuses Escape.                            |
| `position`                       | `'center'`      | As the dialog's.                                                   |
| `width`                          | `message-width` | A CSS length. The dialog's `message-width` token, 24rem, if unset. |
| `restoreFocus`                   | `true`          |                                                                    |
| `panelClass` / `backdropClass`   | —               | Classes on the pane or the scrim.                                  |
| `ariaLabel`                      | —               | Names an alert dialog that has no visible title.                   |
| `enterDuration` / `exitDuration` | tokens          | As the dialog's.                                                   |

## Writing the question

- Ask one question in the title, and name the thing: "Delete the project?", not "Are you sure?".
- Say what is lost in the description, and whether it can be undone.
- Name each button for what it does. Cancel is always safe.
- Ask only when the action can't be undone. Where it can, do it and offer Undo in a toast.
- A small confirmation beside the button that asked, with no scrim, is a popover (`@durusu/ui/popover`) with a `popoverTitle` and two buttons in `popoverActions`.
