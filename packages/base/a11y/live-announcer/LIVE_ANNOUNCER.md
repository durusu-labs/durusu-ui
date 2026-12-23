# Durusu Base — Live announcer

`LiveAnnouncer`, a service of `@durusu/base/a11y`, tells screen reader users about something that changed on the
page without moving their focus: a chip was removed, a file finished
uploading, a search found twelve results. A sighted user sees the change; the
announcer makes sure a screen reader user hears it.

```ts
import { LiveAnnouncer } from '@durusu/base/a11y';
```

## Announcing

Inject the service and call `announce()` with the text to read:

```ts
export class ChipGrid {
  private readonly _announcer = inject(LiveAnnouncer);

  private _onRemoved(chip: Chip): void {
    void this._announcer.announce(this._labels.removed(chip._text()), 'polite');
  }
}
```

`announce()` returns a promise that resolves once the message is in the live
region. Most callers don't need it, and mark the call with `void`.

Announce text only. The live region is a plain element, and a screen reader
reads its text content.

## Politeness

The second argument, an `AriaLivePoliteness`, says how urgently the message is read:

- **`'polite'`** waits until the screen reader has finished what it is
  saying. Use it for almost everything.
- **`'assertive'`** interrupts. Keep it for what the user must hear at once,
  such as an error that stops their work.
- **`'off'`** updates the region without it being read.

Without one, the announcer uses the configured politeness, or `'polite'`.

## Clearing a message

By default, a message stays in the live region until the next one. Pass a
duration in milliseconds to clear it sooner, either after the politeness or in
its place:

```ts
announcer.announce('Copied', 'polite', 3000);
announcer.announce('Copied', 3000);
```

A screen reader that reads the page in order would otherwise come across the
last message again. `clear()` empties the region straight away.

## Defaults

Use `provideLiveAnnouncerConfig()` to set the `politeness` and `duration` of a
`LiveAnnouncerConfig` for the application, or for a route or a component and everything inside it. The
arguments of each call take precedence:

```ts
providers: [provideLiveAnnouncerConfig({ politeness: 'assertive', duration: 5000 })];
```

The options given are merged with those configured above, as every Durusu
config is. See `CONFIG.md`.

## How messages are timed

Each call clears the region, then writes the new message 100 milliseconds
later. Screen readers read the same text again only when the region was
cleared first, and some drop a message written in the same moment as the
clear. The delay lets "Copied" be announced twice in a row.

Calls made in quick succession are combined. Each new call replaces the
message waiting to be written, so only the last one is read, and every call's
promise resolves when it is written. A message given a duration can't clear a
later one, because each call cancels the earlier call's timers.

## Inside a modal

Some screen readers ignore everything outside an element with
`aria-modal="true"`, and the live region sits at the end of the body, outside
every dialog. On each announcement, the announcer adds the region's ID to the
`aria-owns` of every open modal, which makes the region part of the modal for
assistive technology, wherever the modal is rendered. A modal's own `aria-owns`
references are kept.

The announcer remembers the modals it has added itself to, forgets those that
have closed, and takes its ID back from the rest when it is destroyed.

## Your own live region

To announce through an element of your own, such as one placed inside a
particular layout, provide it with `LIVE_ANNOUNCER_ELEMENT`:

```ts
providers: [{ provide: LIVE_ANNOUNCER_ELEMENT, useValue: document.getElementById('status') }];
```

The announcer writes to it and sets its `aria-live`, and gives it an ID if it
has none, so that a modal can reference it. When the announcer is destroyed,
it empties your element and leaves it in the page.

## Server rendering and teardown

A live region created on the server is marked with `data-server`. In the
browser, the announcer removes it when it creates its own, since nothing
references it. Live regions of other applications in the page are left alone.

When its application is destroyed, the announcer drops any message still
waiting to be written, resolves its promise so that nothing waits for it, and
removes the live region it created.
