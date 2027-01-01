# Durusu UI — Carousel

Shows a row of slides one view at a time: featured products, a hero banner, testimonials, a gallery, a tour. People swipe it, drag it with a mouse, scroll it with a trackpad, press its buttons or dots, or use the arrow keys while focus is inside. It can rotate on its own.

```ts
import { CarouselModule } from '@durusu/ui/carousel';
```

```html
<durusu-carousel aria-label="New arrivals" slidesPerView="3">
    @for (product of products; track product.id) {
        <durusu-carousel-slide [label]="product.name">…</durusu-carousel-slide>
    }
</durusu-carousel>
```

`CarouselModule` brings the carousel, its slide, its two template slots and `carouselStagger`. Each is standalone too.

## When to use

| For                                              | Use                                |
| ------------------------------------------------ | ---------------------------------- |
| A few related items, any of which can be skipped | a carousel                         |
| Content everyone must see                        | a list or a grid, never a carousel |
| Sections read in any order                       | tabs                               |
| Many items to browse and compare                 | a grid list                        |

Do not autoplay by default: rotation is something a person asks for. The carousel draws no play and pause button of its own: a rotating carousel needs one of yours, wired to `play()`, `pause()` and `playing()`, so that people can stop slides that move on their own (WCAG 2.2.2).

## Anatomy

1. **Viewport**: the row the slides scroll in, clipping them. The browser scrolls and snaps it, so a finger's swipe, momentum and right to left are native; the carousel glides its own moves.
2. **Slide**: one item, a `radius-xl` panel in `surface-subtle`, padded 24px, 16px from the next. The next slide's edge peeks into view so that people know there is more.
3. **Previous and next**: medium raised icon buttons over the slides' edges, 12px in.
4. **Indicators**: a dot a page, in a tab list. The current one stretches into a `primary` pill, which fills as the turn runs while it rotates.

No slide is ever copied, not even for a loop: what you write is what there is. A slide can hold a carousel of its own, which keeps its own options, keys and pointer. A word too long for its slide breaks.

## API

### `<durusu-carousel>`

`Carousel`, exported as `durusuCarousel`. A `region`: give it an `aria-label` or `aria-labelledby`; development builds warn when it has neither.

| Input           | Type                               | Default               | Description                                                                                                                                                                                    |
| --------------- | ---------------------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `slidesPerView` | `number \| 'auto'`                 | `1`                   | How many show at once. A fraction, `1.4`, shows part of the next. `'auto'`: each slide as wide as its content.                                                                                 |
| `slidesPerMove` | `number`                           | a view's whole slides | How many a move goes. One for `'auto'`, which otherwise moves a view at a time.                                                                                                                |
| `breakpoints`   | `CarouselBreakpoints`              | none                  | Settings by the carousel's own width in pixels, each from its width up: `{ 0: { slidesPerView: 1 }, 720: { slidesPerView: 3, peek: false } }`. Takes `slidesPerView`, `slidesPerMove`, `peek`. |
| `align`         | `'start' \| 'center'`              | `'start'`             | `center`: the current slide rests in the middle, its neighbours either side.                                                                                                                   |
| `orientation`   | `Orientation`                      | config, `horizontal`  | `vertical` stacks the slides; give the carousel a height.                                                                                                                                      |
| `effect`        | `CarouselEffect`                   | config, `slide`       | `slide`, `parallax`, `depth` or `fade`. See [Effects](#effects).                                                                                                                               |
| `loop`          | `boolean`                          | `false`               | Past the last page the first comes on, the same way round; before the first, the last.                                                                                                         |
| `rewind`        | `boolean`                          | `false`               | Without a loop: next on the last page runs back to the first, previous on the first to the last.                                                                                               |
| `autoplay`      | `number \| string \| boolean`      | off                   | Rotates, a slide every this many milliseconds, or `'6s'`. Bare, the config's interval.                                                                                                         |
| `navigation`    | `'overlay' \| 'outside' \| 'none'` | config, `overlay`     | The previous and next buttons: over the slides' edges, beside them, or none.                                                                                                                   |
| `indicators`    | `'dots' \| 'counter' \| 'none'`    | config, `dots`        | A dot a page, "3 / 8", or nothing.                                                                                                                                                             |
| `mouseDrag`     | `boolean`                          | config, `true`        | Whether a mouse drags the slides, as a finger swipes them.                                                                                                                                     |
| `peek`          | `boolean`                          | config, `true`        | Whether the next slide's edge shows. Off for a fade and for `'auto'` widths.                                                                                                                   |
| `autoHeight`    | `boolean`                          | `false`               | The carousel is as tall as the slides in view, turning with them, not as tall as the tallest of all. Horizontal only.                                                                          |
| `preload`       | `number`                           | config, `1`           | How many slides either side of the view render their `carouselSlideContent` ahead.                                                                                                             |
| `[(index)]`     | `number`                           | `0`                   | The slide at rest at the viewport's start, or centre. From 0, clamped.                                                                                                                         |

| Output           | Type                  | Emits                                                                                                                                                            |
| ---------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `slideChange`    | `CarouselSlideChange` | Once a move settles on a new slide: `{ index, previousIndex, page, source }`. `source` is `navigation`, `indicator`, `keyboard`, `autoplay`, `gesture` or `api`. |
| `rotationChange` | `boolean`             | Whether it plays, as `playing()` says, each time that changes.                                                                                                   |

| Member                             | Description                                                                  |
| ---------------------------------- | ---------------------------------------------------------------------------- |
| `next()`, `previous()`             | A page on or back.                                                           |
| `goTo(index)`                      | To a slide, the shorter way round a loop.                                    |
| `play()`, `pause()`                | Plays and stops rotation: `play()` also plays under a pointer that holds it. |
| `count()`, `page()`, `pageCount()` | Signals: the slides, the page at rest, the pages.                            |
| `canGoPrevious()`, `canGoNext()`   | Signals, for controls of your own.                                           |
| `playing()`                        | Signal: it rotates unless stopped; what a play and pause control shows.      |
| `rotating()`                       | Signal: rotating now.                                                        |

### `<durusu-carousel-slide>`

`CarouselSlide`, exported as `durusuCarouselSlide`. A `group`, "slide", named "Summer sale, 2 of 5" or "2 of 5".

| Input   | Type      | Default | Description                                                |
| ------- | --------- | ------- | ---------------------------------------------------------- |
| `label` | `string`  | `''`    | The slide's name, said before where it stands.             |
| `span`  | `number`  | `1`     | How many slides' widths it takes, with the gaps between.   |
| `flush` | `boolean` | `false` | No padding: for a picture, or a card that fills the slide. |

### `ng-template[carouselSlideContent]`

`CarouselSlideContent`. Content rendered once the slide comes within `preload` slides of the view, and kept from then on: heavy pictures, video, a map.

```html
<durusu-carousel-slide [label]="photo.alt" flush>
    <ng-template carouselSlideContent><img [src]="photo.src" [alt]="photo.alt" /></ng-template>
</durusu-carousel-slide>
```

### `[carouselStagger]`

`CarouselStagger`. Marks a part of a slide to arrive on its own in the `fade` effect: once the old slide's words are gone, its marked parts come in one after another, in the order written, `stagger-interval` (80ms) apart, each rising `stagger-distance` (12px) as it fades in. Each moves alone on a layer of its own, with nothing above it scaling, so its text slides without shimmering and lands on a whole pixel. Going out, only the marked parts fade away first, so the rest of the slide, such as a picture or a gradient behind them, crosses with the next slide's. In the other effects they are plain content; under reduced motion they fade in turn without rising.

```html
<durusu-carousel-slide [label]="album.title" flush>
    <img carouselStagger [src]="album.art" alt="" />
    <h2 carouselStagger>{{ album.title }}</h2>
    <p carouselStagger>{{ album.blurb }}</p>
    <div carouselStagger><button durusuButton>Play</button></div>
</durusu-carousel-slide>
```

### `ng-template[carouselIndicator]`

`CarouselIndicator`. Each page's indicator drawn your way, such as a thumbnail. The carousel keeps the tab around it, its name and its keys. Context: `CarouselIndicatorContext`, `$implicit` the page, `start` its first slide, `current`, `label`.

```html
<ng-template carouselIndicator let-page>
    <img [src]="photos[page].thumb" alt="" />
</ng-template>
```

## Pages

A page starts every `slidesPerMove` slides, and the last starts where the row ends, so that no empty space follows the last slide: 9 slides 3 to a view are 3 pages; 7 are 3, the last starting at the fifth. A swipe can stop at any slide; the dots say which page it is on. `'auto'` widths move a view at a time, on to the last slide that showed in part. A slide of its own width that changes size, an image in it loading, is measured again.

## Loop and rewind

With `loop`, past the last page the first comes on in the same direction, without copies: the slides are laid round by their CSS `order`, out of sight, and the scroll is moved by as much in the same frame, so nothing on screen shifts. A slide keeps its place for a reader and the tab order; only where it is drawn moves. That needs a page to spare beyond a view (`slidesPerView` plus `slidesPerMove` slides, rounded up, and centred one more each side). With fewer, or with `'auto'` widths, a loop runs back to the start, as `rewind` does.

## Effects

| `effect`   | A move                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `slide`    | Scrolls the row along.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `parallax` | Scrolls the row along; what each slide holds drifts slower than its frame, as if seen through a window, by `parallax-amount` (0.4) of the slide's way in or out. Best with full-width slides, `peek` off.                                                                                                                                                                                                                                                                                                               |
| `depth`    | Scrolls the row along; the slides recede as they leave the view, to `depth-scale` (0.86) and `depth-opacity` (0.55) a whole slide out. Best centred, with neighbours showing.                                                                                                                                                                                                                                                                                                                                           |
| `fade`     | One slide at a time, in place. The two slides cross over the whole of `slide-duration`, one out exactly as the other comes in, adding up (`plus-lighter`) to one whole ground even when they are see-through, so the page never shows between them. Their words go through: the old slide's (only its `carouselStagger` parts, if it has any) fade out over the first 35%, the new one's come in over the rest, so two slides' text never shows at once. Nothing scales; parts marked `carouselStagger` follow in turn. |

`parallax` moves the slide's children with `translate`, and `depth` scales the slide about its centre: give neither a `translate` or `scale` of your own. Both follow every move, drag, swipe and wheel frame by frame. Under reduced motion they hold still, and a move is a plain scroll.

## Motion

A move by a button, a dot, a key, rotation, `goTo()` or a mouse let go glides over `slide-duration` and `slide-easing` (600ms, `easing-enter`): quick to answer, long to land, the same time for a page in every browser, a long jump a little longer, at most half again. It builds up over the first frames rather than jumping, never leaving faster than three times its average pace. A move that takes over from another, such as a second press of next, carries on at the speed the row already has, with no stop between; a mouse let go glides on at the speed it was let go, sooner for a flick. Snapping is off while it moves and on again where it lands. A finger, a wheel or a drag takes over from a move at once; a resize lands it, and the slide at rest stays at rest through a resize. A fade and an `autoHeight` turn take the same time. Under reduced motion every move is immediate. Hidden, in a closed tab or panel, a move goes to its slide without scrolling, and the carousel opens there.

## Rotation

As the WAI-ARIA carousel pattern has it:

- It has no play and pause button of its own. Put one of yours first, before the carousel, showing `playing()`: pause, "Stop automatic slide show", while it plays; play, "Start automatic slide show", once stopped. A mouse holding the carousel does not change `playing()`, so one press stops it. See "Controls of your own" in the examples.
- A mouse or a pen over the carousel holds it; the current pill's fill stops. `play()` plays it under the mouse until the mouse leaves.
- Keyboard focus inside stops it until `play()`. With no rotation to stop, focus leaves it as it is, so that rotation added later plays.
- A move of the person's own, a button, a dot, a swipe, a drag or a wheel along the slides, moves it on and rotation goes on from there, with a whole turn for the new slide. A drag or a finger on the slides pauses it while it lasts. `stopOnInteraction: true` makes such a move stop it until `play()`.
- It starts stopped under reduced motion. A hidden page, a carousel scrolled out of view, a drag and a finger on the slides pause it.
- While it rotates the live region is quiet. The current pill fills as its turn runs; a pause holds it, and the turn goes on with what was left. A new `autoplay` interval counts from the time the turn has run, as the pill does. Stopped, the current pill is whole. Past the last slide rotation goes back to the first.

## Keyboard

| Where           | Key                 | Does                                                                                                         |
| --------------- | ------------------- | ------------------------------------------------------------------------------------------------------------ |
| Anywhere inside | ← →, or ↑ ↓ stacked | The previous or next page. Right to left, ← and → swap. Left to fields, sliders, lists and grids in a slide. |
| The dots        | ← →, ↑ ↓            | Along the tabs, going there; one tab stop for them all. They wrap.                                           |
| The dots        | Home, End           | The first page, the last.                                                                                    |
| A button        | Enter, Space        | Previous, next.                                                                                              |

## Pointer

A finger swipes the row natively; under two slides to a view a fling stops at the next slide. A mouse drags it when `mouseDrag` is on: nothing snaps or is selected while it does. Let go, it is thrown as far as its speed carries it, a quarter of a second on, and glides to the slide nearest there; under two slides to a view, to the slide nearest where it was let go, or the next if flicked or pulled past 40px. Pulled past an end without a loop, the slides give inside the viewport, less the further they go, and settle back when let go. In a loop, once a swipe or a trackpad's scroll comes to rest the slides are laid round again, so that there is always room to go on. A drag that ends over a link does not click it; images and links inside start no drag of their own; a pointer in a field selects text. In the fade effect a sideways swipe past 40px moves it; a scroll down the page does not.

## Accessibility

- A `region`, "carousel", named by its `aria-label`; each slide a `group`, "slide", named "2 of 5".
- The buttons control the viewport (`aria-controls`). At an end, without a loop or a rewind, they are disabled but stay focusable (`aria-disabled`), so focus is never lost to the page.
- The dots are a `tablist`, "Choose slide", each a `tab` with `aria-selected`, controlling its page's first slide, named "Slide 2 of 5" or "Page 2 of 3". A dot is 8px; its target is 24px tall and meets its neighbours edge to edge.
- A live region says "Slide 3 of 8" or "Slides 4 to 6 of 12" once a move settles, not as the row scrolls past other slides; quiet while it rotates.
- Faded out, a slide is `inert`; focus in it moves to the viewport.
- The viewport is a tab stop of its own only while nothing in the slides is, which it follows as their content changes.
- In forced colours slides keep an edge, dots are drawn as borders, the current one in `Highlight`.

## Configuration

```ts
providers: [
    provideCarouselConfig({ indicators: 'counter', autoplayInterval: 7000 }),
    provideCarouselLabels({ previous: 'Diapositive précédente', next: 'Diapositive suivante' })
];
```

| Config              | Default        |
| ------------------- | -------------- |
| `orientation`       | `'horizontal'` |
| `effect`            | `'slide'`      |
| `navigation`        | `'overlay'`    |
| `indicators`        | `'dots'`       |
| `mouseDrag`         | `true`         |
| `peek`              | `true`         |
| `autoplayInterval`  | `5000`         |
| `stopOnInteraction` | `false`        |
| `preload`           | `1`            |

| Label                             | Default                                                                                                   |
| --------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `carousel`, `slide`               | `'carousel'`, `'slide'`: the role descriptions                                                            |
| `previous`, `next`                | `'Previous slide'`, `'Next slide'`                                                                        |
| `indicators`                      | `'Choose slide'`                                                                                          |
| `slideIndicator`, `pageIndicator` | `` (position, total) => `Slide ${position} of ${total}` ``, `Page …`                                      |
| `slideLabel`                      | `` (position, total, label) => label ? `${label}, ${position} of ${total}` : `${position} of ${total}` `` |
| `status`                          | `` (first, last, total) => `Slide ${first} of ${total}` ``, or `Slides … to … of …`                       |

## Theming

```scss
.collections {
    @include durusu.carousel-overrides((
        slide-gap: 8px,
        slide-border-radius: 0,
        current-indicator-background-color: var(--durusu-sys-tertiary)
    ));
}
```

The mixin sets tokens for the carousels inside its selector: put the class on an element around them. A single slide can also set `--duc-carousel-slide-padding` on itself.

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

The previous and next buttons are Durusu icon buttons: theme them with `button-overrides()`.
