# Durusu UI — Marquee

A row of items that moves past on a loop: customer logos, quotes, prices, news. The marquee repeats the items so that the row never empties, stops under the pointer and while the keyboard is on an item, and a screen reader reads each item once. Under reduced motion nothing moves.

```html
<durusu-marquee aria-label="Our customers">
  <ng-template marqueeContent>
    @for (logo of logos; track logo.name) {
    <img [src]="logo.url" [alt]="logo.name" height="32" />
    }
  </ng-template>
</durusu-marquee>
```

```ts
import { Marquee, MarqueeContent } from '@durusu/ui/marquee';
```

Or, for an NgModule, `MarqueeModule`: the marquee and its content template.

The items go in an `<ng-template marqueeContent>`, as the marquee draws them several times: once for real, and as many copies as it takes to cover its length and the run that is leaving. Each element at the top of the template is one item. Anything can be an item: an image, a card, a button, a line of text.

## API

`durusu-marquee` (`exportAs: 'durusuMarquee'`):

| Input          | Type                         | Default               | Notes                                                              |
| -------------- | ---------------------------- | --------------------- | ------------------------------------------------------------------ |
| `orientation`  | `'horizontal' \| 'vertical'` | config → `horizontal` | Axis the items move along.                                         |
| `speed`        | `number`                     | config → `50`         | Pixels per second. `0` stops the items where they are.             |
| `reverse`      | `boolean`                    | `false`               | Towards the end of the line, or downwards.                         |
| `paused`       | `boolean`                    | `false`               | Two-way: `[(paused)]`.                                             |
| `pauseOnHover` | `boolean`                    | config → `true`       | Stops under a mouse or a pen, not under a finger.                  |
| `autoFill`     | `boolean`                    | config → `true`       | Repeats the items until they fill the marquee.                     |
| `showFade`     | `boolean`                    | config → `true`       | Fades the items out at the two ends.                               |
| `loopCount`    | `number`                     | `0`                   | Loops after which the items stop. `0` never stops.                 |
| `delay`        | `number \| string`           | `0`                   | Before the first loop: milliseconds, or a CSS time such as `0.5s`. |

| Output         | Emits     | When                                     |
| -------------- | --------- | ---------------------------------------- |
| `pausedChange` | `boolean` | `pause()` or `resume()` changes it.      |
| `loopComplete` | nothing   | The items have gone round once.          |
| `complete`     | nothing   | The last of `loopCount` loops has ended. |

| Method      | Does                                                 |
| ----------- | ---------------------------------------------------- |
| `pause()`   | Stops the items where they are.                      |
| `resume()`  | Lets them move again.                                |
| `restart()` | Starts again from the first loop, without the delay. |

`ng-template[marqueeContent]`: the items. No inputs.

The marquee has no gap input: the space between items is the `gap` token.

## Motion

One loop moves the items by one run of them and its gap, to where the next run looks the same, so the loop has no seam. The speed is in pixels per second and not a duration, so a long row and a short one move alike, and a row keeps its speed when its items change or the page is resized. The items go on from where they are then, and when the speed itself changes.

The items move towards the start of the line: to the left, and to the right in right-to-left text. `reverse` turns them round. A vertical marquee moves them upwards, and downwards with `reverse`.

- **Filling.** A few items in a wide marquee repeat until they cover it. With `[autoFill]="false"` a run is at least as long as the marquee instead: the items leave on one side before they come back on the other, as a news ticker does. Items longer than the marquee look the same either way.
- **Pausing.** The items stop under a mouse or a pen, unless `[pauseOnHover]="false"`, and not under a finger, as a tap would leave them stopped. That is read from the pointer itself, so a mouse stops them on a laptop with a touch screen too. `paused` stops them from the app.
- **Loops.** `loopCount` stops the items after that many loops, where they started. `restart()` plays them again.
- **Fade.** The two ends fade over `fade-size`, at most a quarter of the marquee. The fade is a mask, so it works over any background. Across the axis nothing is cut: an item's shadow or focus ring shows whole.
- **Print.** One run of the items shows on paper, still, over as many lines as it takes.

A vertical marquee needs a height, as its items would otherwise make it as tall as they are: it is `vertical-height` tall, 20rem, or as tall as your CSS says.

```html
<durusu-marquee orientation="vertical" style="block-size: 100%">…</durusu-marquee>
```

## Accessibility

- The marquee is a `group`. Name it with `aria-label` or `aria-labelledby` when its items mean something, such as "Our customers". A marquee that only decorates needs no name.
- The copies are `aria-hidden`, so each item is read once, and Tab reaches each item once: the copies' buttons and links are taken out of the tab order. They still work under the pointer, so a link works wherever it is pressed.
- While the keyboard is on an item the marquee stops and its fade lifts. An item that is past either end when it takes focus is brought into view.
- Under reduced motion, or with animations off in `provideMotionConfig()`, nothing moves and nothing is copied: the row is still, and scrolls when its items are longer than it. The keyboard can then focus the marquee to scroll it.
- Content that moves for more than five seconds beside other content needs a way to stop it that does not depend on a pointer (WCAG 2.2.2). Give such a marquee a pause button:

```html
<button durusuButton="outlined" type="button" (click)="paused.set(!paused())">
  {{ paused() ? 'Play' : 'Pause' }}
</button>
<durusu-marquee aria-label="Latest news" [(paused)]="paused">…</durusu-marquee>
```

Do not put anything in a marquee that a user must read or act on in time: it is for content that can be missed.

## Config

```ts
provideMarqueeConfig({ speed: 80, showFade: false });
```

| Key            | Default        |
| -------------- | -------------- |
| `orientation`  | `'horizontal'` |
| `speed`        | `50`           |
| `pauseOnHover` | `true`         |
| `autoFill`     | `true`         |
| `showFade`     | `true`         |

Nested providers merge with their parents.

## Theming

```scss
@use '@durusu/ui' as durusu;

.customers {
  @include durusu.marquee-overrides(
    (
      gap: 3rem,
      fade-size: 6rem
    )
  );
}
```

| Token             | Default | What it sets                                   |
| ----------------- | ------- | ---------------------------------------------- |
| `gap`             | `16px`  | Space between two items, and between two runs. |
| `fade-size`       | `3rem`  | Length of the fade at each end.                |
| `vertical-height` | `20rem` | Height of a vertical marquee.                  |

See [TOKENS.md](./TOKENS.md).

## Server rendering

On the server nothing is measured, so the marquee renders one run of its items, still. The browser measures them, adds the copies and starts the loop.
