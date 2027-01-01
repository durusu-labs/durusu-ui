# Durusu UI — Card

A static surface that groups related content about one subject: a product, a post, a person, a figure. It is not interactive and has no states of its own.

```html
<durusu-card>
  <header cardHeader>
    <durusu-avatar aria-hidden="true">GH</durusu-avatar>
    <h3 cardTitle>Lake Tahoe, at dawn</h3>
    <p cardSubtitle>Grace Hopper · 2 hours ago</p>
    <button durusuIconButton type="button" aria-label="More about this post">…</button>
  </header>
  <img cardImage size="large" src="tahoe.jpg" alt="A lake under a pale sky" />
  <p cardContent>The water was still enough to hold the whole ridge.</p>
  <div cardActions align="end">
    <button durusuButton="text" type="button">Share</button>
  </div>
  <p cardFooter>142 likes · 18 comments</p>
</durusu-card>
```

## The element, or an attribute

`<durusu-card>` is the card. Where the page needs a particular element, put `durusuCard` on it instead, and it keeps its semantics. The attribute's value is the appearance:

```html
<ul class="products">
  <li durusuCard>…</li>
</ul>

<article durusuCard="outlined">…</article>

<form durusuCard (submit)="save()">…</form>
```

A list of cards is a list: `<li durusuCard>` in a `<ul>`. A post in a feed is an `<article>`. A card that is a landmark is an `<article>` or a labelled region; otherwise it has no role.

## Appearances

| Appearance | Ground           | Edge             | Shadow        | For                                                   |
| ---------- | ---------------- | ---------------- | ------------- | ----------------------------------------------------- |
| `raised`   | `surface`        | `outline-subtle` | `elevation-1` | The page. The default.                                |
| `outlined` | `surface`        | hairline         | none          | Where a shadow would be noise: a dense grid, a panel. |
| `filled`   | `surface-subtle` | none             | none          | Inside another surface.                               |

`raised` lifts by its shadow, with its edge in `outline-subtle`. `outlined` is held by its hairline alone, a faint wash of `on-surface`.

Never nest raised cards: their shadows stack. In development a raised card inside a raised card warns once. Inside a raised card, a card is `filled`.

## Inputs

| Input        | Default  | Notes                                                                           |
| ------------ | -------- | ------------------------------------------------------------------------------- |
| `appearance` | `raised` | `raised`, `outlined` or `filled`. Wins over the `durusuCard` attribute's value. |
| `durusuCard` | —        | On the attribute form, the appearance. Empty is unset.                          |

`provideCardConfig({ appearance })` sets it for an injector and the injectors below it; what a card sets wins.

## Slots

Each slot is a directive on the element you choose. All are optional: a card with only content is a card.

| Directive      | Notes                                                                                                     |
| -------------- | --------------------------------------------------------------------------------------------------------- |
| `cardHeader`   | A row at the top: the avatar first, then the title and subtitle in your order, then anything else.        |
| `cardAvatar`   | What leads the header: an image, initials, an icon in a round tile. A `<durusu-avatar>` needs none.       |
| `cardTitle`    | The title, in `title-medium`. Put it on a heading at the level the page needs.                            |
| `cardSubtitle` | A line with the title: under it, or over it as an eyebrow, in the order you write them.                   |
| `cardImage`    | An `<img>`, a `<picture>`, or an element with a background. `size`: `small`, `medium` (default), `large`. |
| `cardContent`  | The body, in `body-medium`: text, a list, a form's fields, anything.                                      |
| `cardActions`  | Buttons and links. `align`: `start` (default), `center`, `end`, or `stretch` to share the row out.        |
| `cardFooter`   | Quieter text at the foot: a date, a source, a count.                                                      |

### Layout

- **Order:** the card is a column in your order, 8px apart.
- **Images:** `size` sets the height: `small` 6rem, `medium` 8rem, `large` 10rem. Directly in the card, an image runs to its edges, and past the padding when it comes first or last; at the top, the card's corners round it.
- **Thumbnails:** in the header, an image is a square at its size's height, at the end beside the title, as cover art is.
- **Header alignment:** the avatar and what follows the title are centred on the text beside them.
- **Width:** in a grid or a row, a card gets no wider than its place: a word too long for it wraps.
- **Actions:** 16px below what comes before them, and at the foot of the card however tall a grid row stretches it, so a row of product cards lines its buttons up.

## Interaction

The card is not interactive. Two patterns cover what pages need:

- **The whole card is a link, with nothing else to press:** wrap the card in the link. The link draws nothing of its own: the card shows its hover and press as a tint of `on-surface`, a raised card lifts to `elevation-2` on hover, and the focus ring is drawn around the card in `primary`. A `<button>` around a card works alike, but a button holds only phrasing content, so no headings. Disabled, it dims the card and shows no states.
- **The card goes somewhere, and holds a button too:** make the title the link, and stretch its hit area over the card with an `::after` at `inset: 0`; the card is `position: relative`. Lift the button above it with `position: relative; z-index: 1`; the card keeps that layer inside itself, so the button never rises over a sticky bar. Draw the focus ring on the card with `:has(a:focus-visible)`, since the card clips what is drawn past its edge.

## Accessibility

- **Headings:** put `cardTitle` on a heading at the level the page's outline calls for, so a page of cards can be read by its headings.
- **Images:** give each image its `alt`, or `alt=""` for one that only decorates. An element with a background image needs `role="img"` and an `aria-label` when it says something.
- **Avatars:** initials and icons repeat the name beside them. Hide them with `aria-hidden="true"`.
- **Loading:** while a card's data loads, set `aria-busy="true"` on it and keep its shape with placeholders.
- **Contrast:** under `prefers-contrast: more`, every appearance draws its edge in the text's colour. Under forced colours, every card's edge is drawn in `CanvasText`, and a wrapping link's focus ring in `Highlight`.
- **Print:** the shadow is dropped, a card is not split across pages, and its actions are hidden.

## Theming

`card-overrides()` retokens the cards under a selector, and fails the build on an unknown token. The corner is the `border-radius` token, `radius-xl` by default. A single card sets the `--duc-card-*` hooks on its own class:

```scss
@use '@durusu/ui' as durusu;

.pricing {
  @include durusu.card-overrides(
    (
      border-radius: durusu.token(radius-2xl),
      subtitle-text-color: durusu.token(primary)
    )
  );
}

.plan--featured {
  --duc-card-border-width: 2px;
  --duc-card-raised-border-color: var(--durusu-sys-primary);
  --duc-card-raised-elevation-shadow: var(--durusu-sys-elevation-3);
}
```

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

- **The hairline** of an `outlined` card is a wash of `on-surface`, 7% on a light page and 12% on a dark one, so it reads alike on both, in any theme's hue.
