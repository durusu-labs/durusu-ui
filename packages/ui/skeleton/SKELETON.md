# Durusu UI — Skeleton

Placeholders in the shape of content that is loading: lines of text, an image or a card, an avatar, a ring such as a circular meter. A group around them is the loading container: busy, with one hidden label that says what is loading. The skeletons themselves are hidden from screen readers.

```html
<durusu-skeleton-group label="Loading profile">
  <durusu-skeleton shape="circle" [width]="48" />
  <div class="title"><durusu-skeleton width="9rem" /></div>
  <div class="body"><durusu-skeleton [lines]="3" /></div>
</durusu-skeleton-group>
```

```ts
import { Skeleton, SkeletonGroup } from '@durusu/ui/skeleton';
```

Or, for an NgModule, `SkeletonModule`: the skeleton and its group.

## API

`durusu-skeleton` (`exportAs: 'durusuSkeleton'`):

| Input         | Type                                          | Default                    | Notes                                               |
| ------------- | --------------------------------------------- | -------------------------- | --------------------------------------------------- |
| `shape`       | `'text' \| 'rectangle' \| 'circle' \| 'ring'` | config → `text`            | What it stands in for.                              |
| `animation`   | `'shimmer' \| 'none'`                         | group → config → `shimmer` | How it shows that it is loading.                    |
| `width`       | `number \| string`                            | as wide as its place       | A number in pixels; a CSS length as written, `60%`. |
| `height`      | `number \| string`                            | `rectangle-height`         | Rectangles only.                                    |
| `strokeWidth` | `number \| string`                            | `ring-stroke-width`        | Rings only: the band, as a ring's `stroke-width`.   |
| `lines`       | `number`                                      | `1`                        | Text only: a paragraph, its last line shorter.      |

`durusu-skeleton-group` (`exportAs: 'durusuSkeletonGroup'`):

| Input       | Type                  | Default            | Notes                                   |
| ----------- | --------------------- | ------------------ | --------------------------------------- |
| `label`     | `string`              | labels → `Loading` | What is loading: "Loading profile".     |
| `animation` | `'shimmer' \| 'none'` | config → `shimmer` | Its skeletons', each one's own winning. |

The skeleton has no size: it takes the size of what it stands in for. Give it the size of the
real content, so that nothing shifts when the content arrives.

## Shapes

- `text`, the default: a 12px bar, `radius-full`, centred in a line as tall as its text's, so a skeleton paragraph is exactly as tall as the paragraph it stands in for: on `body-small` the bars sit 8px apart, on `body-medium` 12px. Put it in an element with that content's type, a `div` with the heading's or the body's; not in the heading itself, which a screen reader would read as an empty heading. `lines` makes a paragraph, its last line 60% wide.
- `rectangle`: an image, a card, a field, `radius-md`. As wide as its place and 96px tall, unless given a `width` or `height`.
- `circle`: an avatar, an icon. 40px, or as wide as its `width`, and always as tall, also in a row that stretches its items: give it the size of the avatar it stands in for.
- `ring`: a circular meter, a radial slider, a spinner, a doughnut chart. A round band with a hole, `6rem` across with a 6px band, a medium circular meter's, or as wide as its `width` and always as tall. `strokeWidth` sets the band, measured from the outer edge in, as an SVG ring's `stroke-width` drawn at radius `50% - stroke / 2`: give it the ring's own size and stroke, and the real ring covers it exactly.

```html
<!-- A large circular meter: 9rem, 8px. -->
<durusu-skeleton-group label="Loading quota">
  <durusu-skeleton shape="ring" width="9rem" [strokeWidth]="8" />
</durusu-skeleton-group>
```

| Stands in for                             | `width`                | `strokeWidth` |
| ----------------------------------------- | ---------------------- | ------------- |
| Circular meter, `small`                   | `4rem`                 | 6px           |
| Circular meter, `medium`                  | `6rem`                 | 6px           |
| Circular meter, `large`                   | `9rem`                 | 8px           |
| Radial slider, `small`, `medium`, `large` | `4rem`, `6rem`, `9rem` | 6px           |
| Circular progress, `medium`               | 32px                   | 3px           |
| Doughnut chart                            | its size               | its band      |

A ring stands in for the ring only: put a text skeleton beside or under it for a label.

Text and rectangles fill their place in a flex row too, where a block would shrink to nothing. In a box as wide as its content, such as an inline-block, a float or an absolutely placed box, there is no place to fill: there they are 64px wide, `min-width`, unless given a `width`.

## Motion

- `shimmer`, the default: a highlight sweeps from the start of the line to its end on a loop, once every 1.6s, from the right in right-to-left text. The band is fixed to the screen, not to each skeleton: it crosses every skeleton at one speed, as one sweep, however wide each is. Where a browser keeps no background fixed, such as iOS Safari or inside a transformed element, each skeleton sweeps on its own, still at one speed.
- `none`: still.

A skeleton shows only after 300ms, `show-delay`, so a quick load shows nothing.

When the content arrives in its place, a group, or a skeleton outside one, fades out over it in 150ms: it leaves the flow where it was drawn, and the content takes its place beneath it, so nothing shifts. A skeleton that has not shown yet is removed at once. Show the content and remove the skeleton in the same change, as with `@if` and `@else`, and make the group itself what comes and goes. A box of your own around it in the `@if` stays until the fade ends, and pushes the content down meanwhile:

```html
@if (profile(); as profile) {
  <app-profile [profile]="profile" />
} @else {
  <durusu-skeleton-group label="Loading profile">…</durusu-skeleton-group>
}
```

The shimmer stops and the block is static when the system's motion is `reduced` or `disabled`, or, with no motion set, when the operating system asks for reduced motion. Content then replaces the skeleton at once.

## Accessibility

- A skeleton is always `aria-hidden`: it has nothing to read.
- A group is the loading container, `aria-busy="true"`. It holds its label for a screen reader, hidden from sight, where the content will be, and announces it once, politely, when its skeletons show. Groups that appear together are announced together, in the page's order, each label once: "Loading profile, Loading feed". A group gone by then, its content already there, is left out. Put one group around everything that loads together: a list, not each row.
- In a button or a link, a skeleton alone leaves it with no name: put a group in it, or name the control.
- Without a group, mark the region that is loading `aria-busy="true"`.
- When the content arrives, it replaces the group. If its arrival matters to someone not looking at it, announce that yourself.
- In forced colours, skeletons fill in `GrayText`, the colour of disabled text; the shimmer, a gradient, is dropped there and stops.
- Don't skeleton controls or headings that are already known: render them.

## Configuration

```ts
providers: [
  provideSkeletonConfig({ shape: 'rectangle', animation: 'none' }),
  provideSkeletonLabels({ loading: 'Chargement' })
];
```

Each config value is also an input, which wins. A group with no label, or a blank one, says the labels' `loading`.

## Misuse

In development these warn in the console:

- an `aria-label` on a skeleton, which is never read: name its group;
- a `shape` or `animation` it does not take, which is dropped for the default;
- a negative `width`, `height` or `strokeWidth`, which is dropped;
- `lines` on a shape other than text, which draws none, or lines below 1 or not a whole number, which draw one;
- a `height` on text, as tall as its lines, or on a circle or a ring, as tall as it is wide, which is ignored;
- a `strokeWidth` on a shape other than a ring, which is ignored.

## Theming

```scss
@use '@durusu/ui' as durusu;

.gallery {
  @include durusu.skeleton-overrides(
    (
      border-radius: durusu.token(radius-xl),
      shimmer-width: 24rem
    )
  );
}
```

The mixin themes the skeletons inside the element it is on. A name it does not know fails the build. Without Sass, set the same names as custom properties, `--duc-skeleton-<name>`, on any element.

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

The fill and the band are washes of the text colour, so they show on any ground: the page, a card, a dialog.

Stable classes: `duc-skeleton`, `--text`, `--rectangle`, `--circle`, `--ring`, `--animation-shimmer`, `--animation-none`, `--leaving`; `duc-skeleton__line`; `duc-skeleton-group`, `--leaving`, `duc-skeleton-group__label`.
