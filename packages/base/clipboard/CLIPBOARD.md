# Durusu Base — Clipboard

`@durusu/base/clipboard` is the clipboard entry point of the base. It copies text to the clipboard, for the "Copy" button beside a code sample, a share link or an API key. It has a
directive for the common case and a service for the rest.

```ts
import { ClipboardService, CopyToClipboard } from '@durusu/base/clipboard';
```

## The quick way: a button

Put `durusuCopyToClipboard` on the element the user clicks, with the text to copy:

```html
<button [durusuCopyToClipboard]="snippet" (copiedToClipboard)="onCopied($event)">Copy</button>
```

`(copiedToClipboard)` emits `true` or `false` once the copy has finished, so the button can say "Copied" or show an error. It reports nothing once the directive has been destroyed.

The directive copies the text as it was at the moment of the click, even if the binding changes while it is still trying.

## Two ways to copy

Browsers offer two ways in, and the clipboard uses both:

- **`navigator.clipboard.writeText()`** is the modern one. It is asynchronous,
  works only in a secure context, and may be refused by a permission or a
  browser policy.
- **A hidden textarea and `document.execCommand('copy')`** is the older one.
  It works almost everywhere, but only while the user's activation holds: in
  the task of the click itself, or very soon after.

The two fail differently, so the clipboard tries `navigator.clipboard` first and falls back to the textarea.

## User activation

A browser lets a page write to the clipboard only in response to something the user did. That permission, the user's activation, is short-lived. WebKit, in particular, does not keep it across an `await`.

That shapes how a copy has to run from an event handler:

1. **Stage the textarea first,** during the click, before anything is
   awaited. Filling a textarea makes the page lay out again, and for a large
   string that can take longer than the activation lasts.
2. **Await only when there is something to await.** If `navigator.clipboard`
   isn't there, waiting for nothing still spends the activation, and the
   textarea would then fail too. `canWriteAsync` says whether there is
   anything to try.
3. **After a refused write, fall back anyway,** but as best effort: the
   activation may already be gone.

`CopyToClipboard` does all three. To do it yourself, use `prepareCopy()`:

```ts
async onClick(): Promise<void> {
    const pending = this._clipboard.prepareCopy(this.text);
    try {
        const copied =
            (this._clipboard.canWriteAsync && (await this._clipboard.writeAsync(this.text))) ||
            pending.copy();
        this._report(copied);
    } finally {
        pending.destroy();
    }
}
```

## ClipboardService

| Member              | What it does                                                                     |
| ------------------- | -------------------------------------------------------------------------------- |
| `copy(text)`        | Tries `navigator.clipboard`, then the textarea. Resolves with whether it copied. |
| `writeAsync(text)`  | Tries `navigator.clipboard` only. Resolves `false` rather than rejecting.        |
| `copySync(text)`    | Copies through the textarea, straight away. Returns whether it copied.           |
| `prepareCopy(text)` | Stages the textarea and returns a `PreparedCopy`, to copy later.                 |
| `canWriteAsync`     | Whether `navigator.clipboard` is there to try.                                   |

`copy()` keeps the activation when it can: with no `navigator.clipboard` to try, it copies through the textarea in the caller's own task. Only after a refused write does it fall back across an `await`.

None of them throws. A refused, missing or misbehaving `navigator.clipboard` gives `false`, and in development the reason is logged, because an insecure context, a denied permission and spent activation look the same otherwise. On the server, every method gives `false` and does nothing.

## PreparedCopy

`prepareCopy()` returns a `PreparedCopy`: the text, staged in a hidden textarea.

- **`copy()`** selects the text, runs the copy command, and gives focus back
  to the element that had it, including an SVG element. It returns whether the
  text was copied, and `false` once destroyed.
- **`destroy()`** removes the textarea. Call it when you are done, whether or
  not you copied. Calling it again does nothing.

The textarea is read-only, hidden from assistive technology, and placed off screen to the side but at the top, so that focusing it neither moves the viewport on iOS Safari nor scrolls the page. In fullscreen, it is placed inside the fullscreen element, because the browser copies only from content there.

Note that a textarea normalises line endings, so text with CRLF is copied with LF through it. `navigator.clipboard` copies the text as given.

## Retries

The textarea copy can fail for a moment and then succeed, for instance while a large string is still being laid out. `copyToClipboardAttempts` sets how many times the directive tries it, one millisecond apart:

```html
<button [durusuCopyToClipboard]="log" copyToClipboardAttempts="5">Copy log</button>
```

It applies only to the textarea, never to `navigator.clipboard`. It is at least 1 and at most 50, and a value that is not a number means 1.

To change the default for every button, use `provideCopyToClipboardConfig()` in the application's providers, or in a route's or a component's. Its options are a `CopyToClipboardConfig`, whose one option is `attempts`:

```ts
providers: [provideCopyToClipboardConfig({ attempts: 3 })];
```

The options given are merged with those configured above, so a region of the application can change one option and keep the others. A binding on the element takes precedence over every configured default.

Each click runs its own copy, so clicks faster than a copy can finish are each answered once. When the directive is destroyed, it stops every retry and removes every staged textarea.
