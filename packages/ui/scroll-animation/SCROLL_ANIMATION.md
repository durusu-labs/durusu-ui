# Durusu UI — Scroll animation

Motion tied to scrolling. An element can arrive as it scrolls into view, fading in and rising, sliding or growing into place; elements that come into view together can arrive one after another; a layer can move slower than the page, parallax; and a reading bar can follow how far the reader has got.

```ts
import { ScrollAnimationModule } from '@durusu/ui/scroll-animation';
```

```html
<section durusuScrollAnimation>…</section>

<ul scrollAnimationGroup effect="scale">
    <li durusuScrollAnimation>…</li>
    <li durusuScrollAnimation>…</li>
</ul>

<img scrollParallax="0.3" src="hills.webp" alt="" />

<durusu-scroll-progress [target]="article" />
<article #article>…</article>
```

`ScrollAnimationModule` brings `durusuScrollAnimation`, `scrollAnimationGroup`, `scrollParallax` and `durusu-scroll-progress` / `scrollProgress`; each is standalone too. `exportAs: 'durusuScrollAnimation'`, `'scrollAnimationGroup'`, `'scrollParallax'` and `'durusuScrollProgress'`.

The design system has no page of its own for scroll animation; its Motion rules set the values. Content arriving on the page settles in 800ms on `easing-move`, a soft start and a long glide into place, animating opacity and one transform. Leaving again takes 250ms on `easing-exit`.

## Arriving in view

`durusuScrollAnimation` hides an element until its top comes `offset` above the bottom of what scrolls, `10%` of the visible height by default: the line. Then the element arrives. It is revealed once and stays.

The arrival runs on the Web Animations API, from wherever the element is to wherever your stylesheet puts it. The element's own transitions stay out of it, so a card with a hover transition still arrives in full, and an arrival that is interrupted turns around where it is.

- An element the scroll has passed, however fast, as when the page opens part way down or the reader presses End, shows at once.
- On a server-rendered page, an element already in view as the app starts stays as it is: the reader has seen it.
- An element that takes keyboard focus, or holds the element that does, shows at once.
- Under print, everything shows, whatever pose it waits in, and parallax layers are at rest.

The attribute's value is the effect:

| Effect        | Arrives                                                                                |
| ------------- | -------------------------------------------------------------------------------------- |
| `fade`        | Opacity alone                                                                          |
| `rise`        | Up from below. The default                                                             |
| `slide-start` | From the inline-start side: the left in left-to-right text, the right in right-to-left |
| `slide-end`   | From the inline-end side                                                               |
| `scale`       | Up from slightly smaller                                                               |

`distance` sets how far it travels, or how much it grows: `small` (16px, 98%), `medium` (32px, 96%, the default) or `large` (56px, 92%).

```html
<figure durusuScrollAnimation="slide-start" distance="large" delay="100">…</figure>
```

With `[once]="false"`, an element leaves again, in reverse, when it goes back below the line, and arrives once more when it crosses it. Out of sight, it hides at once. Scrolling up past it never hides what the reader has passed.

### Your own starting pose

An element waits in its effect's starting pose, under the class `duc-scroll-animation--hidden`. Style that class to give it another: the arrival animates `opacity`, `translate`, `scale`, `rotate`, `filter` and `clip-path` from the pose to the element's own style. Write the shown value of a `clip-path` out, such as `inset(0)`, so that the two run into each other. The browser measures a clipped element by what its clip leaves, so collapse a clip onto the element's top edge, `inset(0 0 100%)`, for the line to meet the element's top as usual, and keep transforms out of a pose that clips the element away entirely: Chromium then loses sight of it, and it never arrives. The class and these six properties are the public contract for a custom pose; anything else the class sets, such as `transform` or a colour, changes at once instead of animating.

```scss
.photo {
    clip-path: inset(0);

    &.duc-scroll-animation--hidden {
        opacity: 1;
        clip-path: inset(0 0 100%);
    }
}
```

### What scrolls

Elements are revealed when they show, in the page or inside any scroller. `offset` is measured against the page unless `container` names what scrolls: an element, or a `durusu-scroll-area`. In a container that scrolls across and not down, such as a row of cards, the line is measured from its inline end instead: the right, or right to left, the left. Scrubbing, parallax and reading progress follow the row the same way.

```html
<div class="panel" #panel>
    <div durusuScrollAnimation [container]="panel">…</div>
</div>
```

### Scrubbed

With `scrub`, the arrival follows the scroll instead of playing on its own: it runs as the element's top crosses the bottom third of what scrolls (the first 35% of its pass), on the arrival's curve, and holds wherever the scroll stops. It runs on a CSS scroll-driven animation, a `view()` timeline, where the browser has one, off the main thread, and from script once per frame, only while the element shows, where it doesn't. `offset`, `once` and `delay` don't apply.

Give `scrub` a time instead, in milliseconds or text in `ms` or `s`, and the arrival lags behind the scroll and catches up over that time, smoothing a jerky wheel. That always runs from script.

```html
<div durusuScrollAnimation="scale" scrub>…</div>
<div durusuScrollAnimation="slide-start" scrub="400ms">…</div>
```

An element up to a screen tall finishes arriving when its top is between a third and two thirds of the way down; one taller finishes late, near the top, so scrub the parts inside it instead.

Only elements within a screen of being seen run a timeline. Further down, an element waits in its starting pose; scrolled past, it rests where it arrived, so a long page costs the browser only what is near the reader.

A parent with `overflow: hidden` is a scroll container, though it never scrolls, and a `view()` timeline would follow it and never move. Where one sits between an element and what scrolls, the element runs from script. Clip with `overflow: clip` to keep the timeline.

## Staggered groups

`scrollAnimationGroup` staggers the scroll animations inside it: the ones that come into view together arrive in document order, `stagger` apart, 80ms by default. However many arrive at once, the spread stays within 600ms, a staggered entrance in total, so the step shrinks for long batches. Each member's own `delay` adds to its turn.

The group's `effect`, `distance` and `once` apply to its members, and each member's own inputs win over them.

```html
<ul class="plans" scrollAnimationGroup effect="rise" stagger="80">
    @for (plan of plans; track plan.id) {
        <li durusuScrollAnimation>…</li>
    }
</ul>
```

## Parallax

`scrollParallax` moves an element at a different speed from the scroll. The value is how far it lags behind, from `-1` to `1`: empty is `0.2`, a fifth less ground than the page; `0` moves with the page; a negative rate moves against the scroll. A rate outside the range is held to it, with a warning in development. The element is at its resting place when its centre crosses the centre of what scrolls, so lay it out where it should be seen at that moment.

The movement runs on a `view()` timeline where the browser has one, and from script once per frame while the element is near the visible box where it doesn't, or where an `overflow: hidden` parent would take the timeline over. A layer more than a screen away is held at the end of its pass it would rest at anyway, with no timeline running. Give the layer room to move: clip its parent with `overflow: clip`, and size the layer beyond its frame. In a row that scrolls across, it moves across.

```html
<div class="hero">
    <div class="hero__sky" scrollParallax="0.6"></div>
    <div class="hero__hills" scrollParallax="0.3"></div>
</div>
```

Parallax is decoration. Under reduced motion, and with motion off, the layer stays put.

## Reading progress

`scrollProgress` follows how far the reader has scrolled, from `0` to `1`:

- with no `target`, through everything that scrolls;
- with a `target`, through that element: `0` while its top is below the top of what scrolls, `1` once its bottom has come up to the bottom. A target shorter than the visible box is `1` once all of it shows.

It sets `--duc-scroll-progress` on its element, for your stylesheet, and gives the value as `progress()`, in ten-thousandths, fine enough to drive a long track. As the `durusu-scroll-progress` element it draws a reading bar: a 4px line in `primary`, growing from the inline-start edge. Place it where it should show, such as along the bottom of a sticky header.

```html
<header class="article-header">
    <h1>Brewing a pour-over</h1>
    <durusu-scroll-progress [target]="article" />
</header>
<article #article>…</article>

<span scrollProgress #reading="durusuScrollProgress" [target]="article">
    {{ (reading.progress() * 100).toFixed(0) }}% read
</span>
```

Scrolling is followed with passive listeners, once per frame, shared by every scroll animation on the same scroller, and so are changes of size of what scrolls and of its content.

A section pinned while the page reads through it, its content moving with the reading, is `position: sticky` and a progress through the section:

```html
<section class="gallery" scrollProgress [target]="gallery" #gallery>
    <div class="gallery__pin">
        <ul class="gallery__track">…</ul>
    </div>
</section>
```

```scss
.gallery {
    block-size: 300vh;
}

.gallery__pin {
    position: sticky;
    inset-block-start: 0;
    block-size: 100vh;
    overflow: clip;
    container-type: inline-size;
}

.gallery__track {
    inline-size: max-content;
    translate: calc(var(--duc-scroll-progress) * (100cqi - 100%)) 0;
}
```

## Inputs, outputs and members

`ScrollAnimation`, `[durusuScrollAnimation]`:

| Input                   |                                                                                                       |
| ----------------------- | ----------------------------------------------------------------------------------------------------- |
| `durusuScrollAnimation` | The effect, as the attribute's value. Empty is the group's, then the config's                         |
| `effect`                | The effect, bound. Wins over the attribute. Config, `rise`                                            |
| `distance`              | `small`, `medium` or `large`. Group, then config, `medium`                                            |
| `delay`                 | Time before it starts to arrive: milliseconds, or text in `ms` or `s`                                 |
| `offset`                | How far above the bottom of what scrolls its top has to come: pixels, or `px` or `%`. Config, `'10%'` |
| `once`                  | Whether it is revealed once and stays. Group, then config, `true`                                     |
| `scrub`                 | `true` to follow the scroll, or a time to lag behind it and catch up                                  |
| `container`             | What scrolls: an element, a scroll area, or `null`, the page                                          |

| Output           |                                                          |
| ---------------- | -------------------------------------------------------- |
| `revealedChange` | `true` when it is revealed, `false` when it leaves again |

| Member       |                                                                                           |
| ------------ | ----------------------------------------------------------------------------------------- |
| `revealed()` | Whether it is revealed: shown, or arriving. A read-only signal                            |
| `reveal()`   | Reveals it now, with its arrival and no delay                                             |
| `reset()`    | Hides it again, to arrive the next time it scrolls into view, or at once if it is in view |

`ScrollAnimationGroup`, `[scrollAnimationGroup]`:

| Input                        |                                                                                               |
| ---------------------------- | --------------------------------------------------------------------------------------------- |
| `effect`, `distance`, `once` | For its members, unless they set their own                                                    |
| `stagger`                    | Time between members that arrive together: milliseconds, or text in `ms` or `s`. Config, `80` |

`ScrollParallax`, `[scrollParallax]`:

| Input            |                                                               |
| ---------------- | ------------------------------------------------------------- |
| `scrollParallax` | How much it lags behind the scroll, `-1` to `1`. Empty, `0.2` |
| `container`      | What scrolls: an element, a scroll area, or `null`, the page  |

`ScrollProgress`, `durusu-scroll-progress` or `[scrollProgress]`:

|              |                                                                                                        |
| ------------ | ------------------------------------------------------------------------------------------------------ |
| `container`  | Input. What scrolls: an element, a scroll area, or `null`, the page                                    |
| `target`     | Input. The element whose reading it follows, as an element or an `ElementRef`. Unset, the whole scroll |
| `progress()` | How far the reader has got, `0` to `1`. A read-only signal                                             |

`ScrollAnimationEffect` types the effects, `ScrollAnimationScrub` the `scrub` values, and `ScrollAnimationContainer` the containers.

## Motion and accessibility

- Motion follows the system's animation service, `provideMotionConfig()`:
  - enabled: as above;
  - reduced, by the user's `prefers-reduced-motion` setting: every effect is a fade alone, at the engine's capped duration, and parallax stays put. A scrubbed element still fades with the scroll;
  - disabled, by the config or `NoopAnimations`: nothing is hidden, and nothing moves.
- Nothing is hidden on the server, nor in a browser without `IntersectionObserver`, so content never depends on script to be seen. In the browser an element is hidden from its first render until it arrives. On a server-rendered page, what is in view as the app starts stays as it is, and what is below waits, unseen, to arrive. Where the browser has no Web Animations, an element shows at once.
- A hidden element is still read by screen readers and reached by find-in-page; keyboard focus reveals it at once, so focus never lands on something that can't be seen.
- Only opacity and transforms change, so layout never shifts while things arrive.
- The reading bar is hidden from assistive technology: the scrollbar already tells the same. A `scrollProgress` on your own element is yours to label. In forced colours the bar is `CanvasText`.
- Don't animate what the reader needs at once, such as an error or a form's fields, and don't hide a page's main content behind a reveal.

In development mode it warns for an effect it doesn't know, an `offset` it can't use, and a parallax rate outside `-1` to `1`.

## Performance

- Elements that share what scrolls and an `offset` share one `IntersectionObserver`; nothing runs on scroll to reveal them. A batch of elements that arrive together reads every pose first and writes after, so the browser works out styles once for the batch.
- Arrivals, departures, scrubbed arrivals and parallax on a `view()` timeline move opacity and transforms only, which the browser can run on its compositor. From script, as with a lagged `scrub` or where there is no timeline, each element writes one property per frame, and only while it is near the visible box.
- At rest an animated element keeps `translate: 0px 0px`. Without it each arrival would lay its parent out again, twice. It makes the element a containing block and a stacking context: a `position: fixed` descendant is placed against it, and a `z-index` inside it can't rise above a later sibling. Durusu's pop-ups open in the top layer and aren't affected; keep your own out of animated elements.

Measured in Chromium, with the CPU slowed four times to stand for a mid-range phone, scrolling at reading speed through a grid on the scroll animation lab page:

| Elements | Arrivals | Groups | Scrubbed | Lagged scrub | Parallax |
| -------- | -------- | ------ | -------- | ------------ | -------- |
| 100      | 0.5%     | 1.1%   | 1.7%     | 5.3%         | 0.5%     |
| 1,000    | 19%      | 10%    | 73%      | 95%          | 21%      |

The figures are the share of frames that missed 60 frames a second. A page's own content costs more or less than the lab's plain tiles, so measure yours: as a rule, keep scrubbed and parallax elements to a few dozen on a page.

## Configuration

```ts
providers: [provideScrollAnimationConfig({ effect: 'fade', offset: 80, stagger: 40 })];
```

| Config, `provideScrollAnimationConfig()` | Default  |
| ---------------------------------------- | -------- |
| `effect`                                 | `rise`   |
| `distance`                               | `medium` |
| `offset`                                 | `'10%'`  |
| `once`                                   | `true`   |
| `stagger`                                | `80`     |

Nested providers merge over the ones above them; a group's inputs win over the config, and an element's own inputs win over its group's.

## Theming

```scss
.story {
    @include durusu.scroll-animation-overrides((
        enter-duration: durusu.token(duration-1000),
        enter-easing: durusu.token(easing-enter-emphasized),
        large-distance: 6rem,
        progress-bar-color: durusu.token(tertiary)
    ));
}
```

The mixin sets tokens for the scroll animations and reading bars under its scope. A name it does not know fails the build. Without Sass, set `--duc-scroll-animation-<name>`. The styles are in `@layer durusu.components`, so your own styles win without a fight.

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

Stable classes: `duc-scroll-animation` with `--fade`, `--rise`, `--slide-start`, `--slide-end`, `--scale`, `--small`, `--medium`, `--large`, `--hidden` (waiting to arrive, and the hook for your own starting pose), `--moving` (arriving or leaving), `--scrub`, `--scrub-script` and `--inline` (scrubbed across a row); `duc-scroll-parallax` with `--timeline`, `--script` and `--inline`; `duc-scroll-progress` with `--bar`. The custom property `--duc-scroll-progress` holds a progress's value.
