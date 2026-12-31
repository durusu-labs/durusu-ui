# Durusu UI — Toast

A brief message about something that just happened, shown at the edge of the screen: saved, sent,
archived, failed. `ToastService` stacks toasts at a corner or edge of the viewport, above every
dialog, and announces each to screen readers as it comes. Each toast is an alert
(`@durusu/ui/alert`) in its status's colours, or on the overlay's ground when neutral.
Its icon and its title say the status too, so the colour never carries it alone.

```ts
private readonly toasts = inject(ToastService);

async archive(message: Message): Promise<void> {
  this.remove(message);
  const reason = await this.toasts.show('Message archived.', {
    action: { label: 'Undo' }
  }).closed;
  if (reason === 'action') this.restore(message);
}
```

```ts
import { provideToastConfig, ToastService } from '@durusu/ui/toast';
```

Use a toast for confirmations and background events. Anything the person must act on is an alert
in the page or a dialog. A toast has one action at most, and that action must also be available
elsewhere: the toast may go before it is read.

## Showing

| Method                                         | Notes                                                                                                                                                                                                                                          |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `show(message, options?)`                      | A toast in the config's colour.                                                                                                                                                                                                                |
| `info()`, `success()`, `warning()`, `danger()` | The same, in that colour.                                                                                                                                                                                                                      |
| `promise(work, messages, options?)`            | `loading` with a spinner while the work runs, then `success` or `error` in the same toast, in `success` or `danger`. Returns the work, to await as if it were not wrapped. `success` and `error` can be functions of the value or the failure. |
| `clear(position?)`                             | Closes every toast, or those at one position.                                                                                                                                                                                                  |
| `expanded`                                     | A signal: whether every stack is a list. Starts as the config's.                                                                                                                                                                               |

Each method but `clear()` returns a `ToastRef`:

| Member            | Notes                                                                                                                                                                            |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `closed`          | Resolves with why it closed: `timeout`, `dismiss` (its button, Escape or a swipe), `action`, `program` (`dismiss()` or `clear()`) or `overflow` (newer toasts needed its place). |
| `dismiss()`       | Closes it.                                                                                                                                                                       |
| `update(changes)` | Changes it in place: the message and any option but the position. `action: undefined` removes the action. What it leaves out stays, and its time restarts.                       |
| `id`              | The ID of the toast's element.                                                                                                                                                   |

A closed toast's ref does nothing.

## Options

Unset options take their value from `provideToastConfig()`, then the defaults. Provide the config
at the application's root: the service is the application's.

| Option         | Default                       | Notes                                                                                                                                    |
| -------------- | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `title`        | —                             | A short heading above the message, with a word for the status: "Saved", "Not sent".                                                      |
| `color`        | `'neutral'`                   | `info`, `success`, `warning` or `danger`, each with its own icon in its colour, or `neutral`. The toast takes the tonal alert's colours. |
| `position`     | `'top-end'`                   | `top-start`, `top-center`, `top-end`, `bottom-start`, `bottom-center`, `bottom-end`. Logical: `start` and `end` mirror under RTL.        |
| `duration`     | `5000`, `8000` with an action | Milliseconds shown. `0` or `Infinity` keeps it until it is dismissed.                                                                    |
| `action`       | —                             | `{ label, handler?, dismissOnClick? }`: one filled button. The handler runs once the toast has closed.                                   |
| `icon`         | `true`                        | Whether the colour's icon shows. A toast with work in progress shows its spinner either way.                                             |
| `dismissible`  | `true`                        | Whether a dismiss button shows, and Escape and a swipe dismiss it.                                                                       |
| `dismissLabel` | `'Dismiss notification'`      | The dismiss button's accessible name.                                                                                                    |
| `live`         | `'auto'`                      | How it is announced: `auto`, where `danger` interrupts and the rest wait their turn; `polite`; `assertive`; or `off`.                    |

The config also sets:

| Config               | Default           | Notes                                                                                                                                                            |
| -------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `durationWithAction` | `8000`            | The duration of a toast with an action, to reach it.                                                                                                             |
| `maxVisible`         | `3`               | Toasts per position. Past it, the oldest make room, once the stack is no longer read. Those with work in progress or a `duration` of `0` stay. `0` for no limit. |
| `expanded`           | `false`           | Whether every toast shows in full, as a list. Else a deck; see The deck.                                                                                         |
| `regionLabel`        | `'Notifications'` | The region's accessible name.                                                                                                                                    |
| `hotkey`             | `'F8'`            | The key, as `KeyboardEvent.key`, that moves focus to the newest toast; `null` for none.                                                                          |

```ts
bootstrapApplication(App, {
  providers: [provideToastConfig({ position: 'bottom-end', expanded: true })]
});
```

## Anatomy

The region, a stack at each position in use, and in each toast: the status icon, the title, the
text, an optional filled button and the dismiss button. The toast is the alert's `outlined`
appearance with the toast's ground: `surface-overlay`, its edge `on-surface` at 7% (12% in dark mode), `radius-xl` and
`elevation-3`, 20rem wide or the viewport less its margins. The icon takes the status's colour. When
neutral, the title is `on-surface` and the text `on-surface-muted`; in a status, the ground and the
text are the tonal alert's. The action is a small filled button in the alert's colours, at the end of the text's row while the toast is wide enough, and under it after. The dismiss
button is the alert's small icon button.

## Time

A toast's time runs only while no one is reading it. A pointer on a stack, a finger resting on it or
keyboard focus inside it pauses every toast in it, and so does the page being out of view, from the
start if it opens in a background tab. A click on a button in it does not hold it. When it resumes, a
toast takes only the time it had left. A stack whose last toast closes is no longer held, so the next
toast there runs its time. On touch, a tap on a toast opens its stack and holds it until a tap
elsewhere.

When the work of a `promise()` ends, its toast moves to the front of its stack, so that newer ones
do not hide the outcome, once the stack is no longer read.

Every colour is shown as long. Give a toast that must wait to be dismissed a `duration` of `0`. Keep
one open while its action is retried with `dismissOnClick: false`, and report each attempt with
`update()`, which starts its time again.

## Accessibility

Toasts are announced through the `LiveAnnouncer`, which writes into a live region already on the
page and re-exposes it to an open modal. So the first toast is heard, and so is one shown from a
dialog. The title and the message are read as one: "Not sent. Check your connection." An error
interrupts; the rest wait. Toasts shown in the same moment are read together, so that none is lost
to the next. `live: 'off'` says nothing, for the steps of a job reported in one
toast; set `live` on the update that brings its outcome.

The region is a labelled landmark, a child of the page, kept in the top layer above every panel
(`TopLayer.keepOnTop`). It is marked modeless (`MODELESS_ATTRIBUTE`), so a modal neither covers it
with its scrim nor makes it inert: toasts stay visible and usable above a dialog, and Escape in a
toast closes the toast, not the dialog. A press on a toast closes no popover or menu beneath. Each stack is a list, newest first.

A toast never moves focus, and it is never in the page's Tab order. `F8` moves focus to the newest
toast, unless the application has handled the key; from there, Tab reaches its buttons and Escape
dismisses it, if it can be dismissed. When a toast with keyboard focus closes, focus moves to the next
toast in its stack, and from the last back to where it was before. After a click it goes straight
back. An action runs after that, so a dialog it opens returns focus to the page, not to the toast.
When an update removes the focused button, focus moves to its toast.

A toast taller than the viewport scrolls. An element shown fullscreen has the toasts above it, though
the browser may keep presses to that element, as it does under a native `<dialog>` opened with
`showModal()`. In print, toasts are hidden.

## The deck

By default a stack is a deck: the newest toast in front, the next two showing as strips behind it,
each a step smaller and cut to the front toast's height. Hovering the deck, or focus inside it, fans
it out into a list, and the gaps between toasts hold the pointer, so that it stays open as the
pointer crosses them. With `expanded`, every stack is a list from the start.

```ts
inject(ToastService).expanded.set(true);
```

## Swipe

On touch, a dismissible toast follows a finger dragged toward the screen edge its stack sits at:
toward the start for a `-start` stack, toward the end for an `-end` stack, either way for a
`-center` one. Let go far enough or fast enough, it goes off that way and closes as dismissed;
short of that, it springs back. It does not move away from its edge. A press on a button, a link or
a field is not a swipe, a toast that cannot be dismissed does not move, and vertical drags scroll
the page. A mouse does not swipe: it has the dismiss button.

## Motion

A toast enters from its screen edge with a fade in 200ms on `easing-enter`, and leaves back
toward that edge in 150ms on `easing-exit`, or slides under the toast in front of it. The
others make and close room in 250ms on `easing-move`, and a deck fans out and closes the
same way. Each toast is placed by one transform from the measured heights of the toasts in front,
and its height is set in pixels, so every move is a CSS transition: a move begun before the last has
finished takes over from where the toast is, rather than jumping. A stack never reflows the page.

The durations are system tokens, so reduced motion shortens them and disabled motion skips them.

## Performance

A toast checks the application's views only when its state changes. The hotkey is listened for on
the document directly, so other keys pass by untouched. A swipe follows the finger by setting a
style on the toast each frame, and listens for the pointer only while it is pressed. Nothing is
created until the first toast, and nothing at all on the server.

## Theming

Type, padding, the gap and the icon's colours are the alert's: theme them with the alert's tokens.
The toast's own tokens set its colours, and place, lift and move it. A status sets its colours on
its own class, such as `.duc-toast--danger`, so override them there. Include the overrides on `html`:
the region is a child of `body`, and its stacks and toasts inherit them.

```scss
@use '@durusu/ui' as durusu;

html {
  @include durusu.toast-overrides((width: 22rem, viewport-margin: 16px));
}
```

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

`border-radius` also sets the alert's radius inside each toast, so that the card and its shadow
agree. `region-z-index` applies only where the browser has no top layer.
