# Durusu UI — Container

Centres a page's content, caps its width, and keeps it off the edges with padding. Fluid, it spans all the room it has instead. The inline and block padding are set apart. It draws nothing.

```html
<durusu-container>…</durusu-container>

<main durusuContainer="medium" paddingBlock="large">…</main>

<section durusuContainer fluid paddingInline="medium">…</section>
```

```ts
import { Container } from '@durusu/ui/container';
```

Import `Container`, or `ContainerModule`.

## API

### `Container`

Selector `durusu-container, [durusuContainer]`, exported as `durusuContainer`.

| Input             | Type                                                 | Default                        | Notes                                                                    |
| ----------------- | ---------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------ |
| `size`            | `'small' \| 'medium' \| 'large'`                     | config → `large`               | The content's largest width. Wins over the attribute's value.            |
| `durusuContainer` | `'small' \| 'medium' \| 'large' \| ''`               |                                | The size, as the attribute's value. Empty is unset.                      |
| `fluid`           | `boolean`                                            | config → `false`               | No cap: spans all its room. A size beside it is ignored, with a warning. |
| `paddingInline`   | `'none' \| 'small' \| 'medium' \| 'large' \| 'auto'` | config → `auto`, nested `none` | Padding at the start and end of the line.                                |
| `paddingBlock`    | `'none' \| 'small' \| 'medium' \| 'large' \| 'auto'` | config → `none`                | Padding above and below the content.                                     |

An unknown padding is dropped, with a warning in development, and the default applies.

### Also exported

`ContainerModule`, `provideContainerConfig`, `ContainerConfig`, `ContainerPadding` and `ContainerSizeAttribute`.

## The cap

| Size     | Content width  | For                              |
| -------- | -------------- | -------------------------------- |
| `small`  | 48rem (768px)  | Reading columns, forms, settings |
| `medium` | 64rem (1024px) | Pages of mixed content           |
| `large`  | 80rem (1280px) | A whole page or app shell        |

The cap is the width of the content. The padding sits outside it, so the content's edges line up across containers whatever their padding. Narrower than its cap plus its padding, the container is as wide as its room, and the content takes what the padding leaves.

The container is centred with `margin-inline: auto` and is `inline-size: 100%` with `box-sizing: border-box`, so it also fills a flex or grid track without overflowing it. Content that is wider still, such as a table in a scroller, scrolls there and does not widen the container.

`fluid` drops the cap and keeps the padding: for a dashboard, a wide table or a board.

## Padding

The two axes are set apart, from fixed spacing stops:

| Step     | Inline                                      | Block                                       |
| -------- | ------------------------------------------- | ------------------------------------------- |
| `none`   | 0                                           | 0                                           |
| `small`  | 16px                                        | 24px                                        |
| `medium` | 32px                                        | 32px                                        |
| `large`  | 64px                                        | 48px                                        |
| `auto`   | 4% of the room, between `small` and `large` | 3% of the room, between `small` and `large` |

Inline `auto` is 16px up to a 400px room, grows with it, and holds at 64px, the page gutter on wide layouts, from a 1600px room. Block `auto` is 24px up to 800px and 48px from 1600px.

## Responsive without breakpoints

The cap and the `auto` padding are percentages of the room the container has: its parent's width, not the viewport's. There are no media queries. Beside a side navigation, the container fits the column left to it and grows when the navigation closes; in a split pane, it follows the pane.

## Bands that run edge to edge

A container caps its own box, so a background that should run edge to edge goes on an element around it, which holds a container of its own:

```html
<header class="app-bar">
  <durusu-container>…</durusu-container>
</header>
<div class="hero">
  <durusu-container paddingBlock="large">…</durusu-container>
</div>
<main durusuContainer paddingBlock="large">…</main>
```

With the same size and padding, the logo, the heading and the main content line up on one edge.

## Nesting

A container inside another takes no inline padding by default, as its parent already keeps the content off the edges. A `small` article column inside a `large` page centres its 48rem in the page's content, with no doubled gutter. Give it `paddingInline` to pad it anyway. The block padding is not affected.

## On your own element

`durusuContainer` makes any element the container, so a page keeps its landmarks: `<main>`, `<section>`, `<header>`. The attribute's value is the size. The element keeps its own `display`: only `<durusu-container>` is made a block. The container adds no role and no attributes beyond its classes.

The styles are in the `durusu.components` layer, so an app's own `display: grid`, `gap` or `margin-block` on the host wins without raising specificity.

## Configuration

```ts
providers: [provideContainerConfig({ size: 'medium', paddingBlock: 'auto' })];
```

| Option          | Type               | Default |
| --------------- | ------------------ | ------- |
| `size`          | `Size`             | `large` |
| `fluid`         | `boolean`          | `false` |
| `paddingInline` | `ContainerPadding` | `auto`  |
| `paddingBlock`  | `ContainerPadding` | `none`  |

Nested providers merge over the ones above them, and a container's inputs win over both: with `fluid: true` here, a container given a size is still capped at it. `paddingInline` from the config applies to outermost containers; nested ones take `none` unless their own input says otherwise.

## Theming

```scss
@use '@durusu/ui' as durusu;

.marketing {
  @include durusu.container-overrides((large-max-width: 90rem, large-padding-inline: 72px));
}
```

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

`auto` is held between the `small` and `large` steps of its axis, so overriding those moves it too. An unknown token fails the build. Each token is also a `--duc-container-*` custom property.

## Right to left

Only logical properties are used: the padding and the centring are the same in either direction.
