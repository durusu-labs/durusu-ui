# Durusu UI — Browser frame

A drawn browser window round a screenshot, a recording or a live page: the window's three buttons, a toolbar of a browser's usual icons, an address bar and a screen. It is for a product page's hero, a changelog, a case study, and the preview of a page in docs. The window is a drawing, hidden from assistive technology. What the screen shows is real content.

```html
<durusu-browser-frame url="kahawa.example/shop">
  <img browserFrameMedia src="/screens/shop.png" alt="The shop page, with this week's six coffees" />
</durusu-browser-frame>
```

```ts
import {
  BrowserFrame,
  BrowserFrameActions,
  BrowserFrameMedia
} from '@durusu/ui/browser-frame';
```

Or, for an NgModule, `BrowserFrameModule`: the frame and its two slots.

## What the screen shows

- **A screenshot.** An `<img browserFrameMedia>` covers the screen and keeps its top when it is cropped. It is an image like any other, so `ngSrc`, `srcset` and `loading="lazy"` work on it.
- **A recording.** A `<video browserFrameMedia>` without `controls` is played by the frame: without sound, on a loop, and only while it is in view. The frame gives it a pause button. A video that has `controls` is left to them.
- **A live page.** Anything else in the frame is the page itself: components that can be read, pressed and tabbed to.
- **An embedded page.** An `<iframe browserFrameMedia>` covers the screen with a document of its own, where its site allows framing.

```html
<durusu-browser-frame url="kahawa.example/shop">
  <video browserFrameMedia src="/screens/shop.webm" poster="/screens/shop.png"></video>
</durusu-browser-frame>

<durusu-browser-frame url="localhost:4200" ratio="auto">
  <app-landing-page />
</durusu-browser-frame>
```

## API

`durusu-browser-frame` (`exportAs: 'durusuBrowserFrame'`):

| Input            | Type               | Default            | Notes                                                                 |
| ---------------- | ------------------ | ------------------ | --------------------------------------------------------------------- |
| `url`            | `string`           | none               | Address in the bar, shown without its scheme. Unset, there is no bar. |
| `ratio`          | `number \| string` | config → `16 / 10` | Width to height: `1.6`, `'16 / 10'`, `'4:3'`, or `'auto'`.            |
| `viewportWidth`  | `number`           | none               | Pixels that the page is laid out at, then scaled to the frame.        |
| `scrollable`     | `boolean`          | `false`            | Scrolls a page taller than the screen instead of cropping it.         |
| `showNavigation` | `boolean`          | config → `true`    | Draws the toolbar's icons.                                            |

`[browserFrameMedia]` (`exportAs: 'browserFrameMedia'`), on an `img`, a `video` or an `iframe`: the media that fills the screen.

| Member      | Type              | Notes                                                   |
| ----------- | ----------------- | ------------------------------------------------------- |
| `recording` | `Signal<boolean>` | Whether the frame plays it: a video with no `controls`. |
| `paused`    | `Signal<boolean>` | Whether a recording is stopped.                         |
| `play()`    | method            | Plays a recording, while it is in view.                 |
| `pause()`   | method            | Stops a recording where it is.                          |

`[browserFrameActions]`: real controls at the end of the toolbar. No inputs.

The frame has no size input: it is a block as wide as its place. It has no corner input either: the corner is the `border-radius` token.

## The address

`url` is written as an address bar writes it: `https://kahawa.example/` shows as `kahawa.example`. A padlock stands before it, except before an address written with `http://`. The address reads left to right in every language, and a long one ends in an ellipsis.

The address is part of the drawing, so a screen reader does not read it. Where the address matters, say it in the text beside the frame, or put a real link in the toolbar:

```html
<durusu-browser-frame url="kahawa.example/docs/brewing">
  <a
    browserFrameActions
    durusuIconButton="text"
    size="small"
    href="https://kahawa.example/docs/brewing"
    target="_blank"
    rel="noopener"
    aria-label="Open the page in a new tab"
  >
    <svg>…</svg>
  </a>
  …
</durusu-browser-frame>
```

Put several controls in one element that has `browserFrameActions`.

## The screen

- **Shape.** The screen is 16 by 10 unless `ratio` says otherwise. What does not fit is cropped from the bottom. With `ratio="auto"` the screen is as tall as what it shows, which suits a live page.
- **Scrolling.** With `scrollable` a page taller than the screen scrolls in it. The screen is then a named group, and a tab stop while the page overflows it and holds nothing that Tab can reach. On paper the page shows whole.
- **Scaling.** `viewportWidth` lays the page out at that width in pixels and scales it to the frame, as a browser's zoom does, so text stays sharp. A desktop layout of 1280 pixels then shows whole in a column of 600, and keeps its shape as the column changes.
- **Container queries.** The page is a size container. A container query in what it shows answers to the page's width, which is `viewportWidth` when it is set. Media queries answer to the window as always, except in an iframe, which is a window of its own.

```html
<durusu-browser-frame url="kahawa.example" [viewportWidth]="390" ratio="3 / 4">
  <app-landing-page />
</durusu-browser-frame>
```

## The toolbar

With `showNavigation`, which is on by default, the toolbar draws a browser's usual icons: a sidebar button, back and forward, and a shield before the address; a reload arrow in the address bar; share, new tab and tabs after it. Off, only the window's three buttons and the address bar are left. Controls in `browserFrameActions` come last, after the drawn icons.

The toolbar gives way to the address as it narrows: under 40rem it keeps only the arrows, and under 28rem only the window's buttons, the address and the actions.

## Accessibility

- The window's buttons, the arrows and the address bar are `aria-hidden` and cannot be focused. They do nothing, so nothing is lost.
- A screenshot needs an `alt`, a recording an `aria-label`, an iframe a `title`. A picture that only decorates takes `alt=""`.
- A live page is ordinary content: it is read, and Tab reaches its controls. Add `inert` to the frame when the page is only there to be looked at.
- A recording plays without sound and has a pause button that the keyboard reaches (WCAG 2.2.2). Under reduced motion, or with animations off in `provideMotionConfig()`, it does not start: the button plays it. It shows as stopped, with the button to play it, where the browser refuses to play a page's videos unasked.
- A screen that scrolls has `role="group"` and the name "Preview of" with the address. It takes `tabindex="0"` when its page overflows it and holds no links or controls: Tab reaches those, and the screen scrolls with them.

## Config

```ts
provideBrowserFrameConfig({ ratio: '4 / 3', showNavigation: false });
```

| Key              | Default     |
| ---------------- | ----------- |
| `ratio`          | `'16 / 10'` |
| `showNavigation` | `true`      |

```ts
provideBrowserFrameLabels({ pause: 'Simamisha', play: 'Cheza' });
```

| Label    | Default                                                               |
| -------- | --------------------------------------------------------------------- |
| `pause`  | `'Pause recording'`                                                   |
| `play`   | `'Play recording'`                                                    |
| `screen` | `address => 'Preview of ' + address`, or `'Page preview'` without one |

Nested providers merge with their parents.

## Theming

```scss
@use '@durusu/ui' as durusu;

.hero {
  @include durusu.browser-frame-overrides(
    (
      border-radius: 1rem,
      elevation-shadow: 0 24px 48px -12px rgb(0 0 0 / 0.25)
    )
  );
}
```

The frame is flat by default, with a hairline edge. `elevation-shadow` lifts it. The window's three buttons are one quiet colour, `control-color`.

| Token                      | Default            | What it sets                          |
| -------------------------- | ------------------ | ------------------------------------- |
| `border-radius`            | `radius-xl`        | The window's corners.                 |
| `border-color`             | `outline-subtle`   | The window's edge.                    |
| `elevation-shadow`         | `none`             | The window's shadow.                  |
| `toolbar-height`           | `44px`             | Least height of the toolbar.          |
| `toolbar-background-color` | `surface-subtle`   | The toolbar's ground.                 |
| `control-color`            | `outline`          | The window's three buttons.           |
| `address-background-color` | `surface`          | The address bar's ground.             |
| `address-text-color`       | `on-surface-muted` | The address and its padlock.          |
| `address-max-width`        | `28rem`            | Widest the address bar grows.         |
| `screen-background-color`  | `surface`          | Behind a page that does not cover it. |

See [TOKENS.md](./TOKENS.md) for all of them.

## Server rendering

The server renders the window and what the screen shows. Nothing is measured there, so a page with a `viewportWidth` is cropped at its full size until the browser scales it, and a recording starts once the browser sees it in view.
