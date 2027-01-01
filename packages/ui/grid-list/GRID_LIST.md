# Grid list

`@durusu/ui/grid-list` lays out tiles of equal weight in rows and columns: photos, videos, products. Each tile is one cell, or a block of them with `colspan` and `rowspan`. Its media comes first, at one ratio for the whole list, and its caption sits under it, never on it, so that the text's contrast never depends on the image. The browser's CSS grid places the tiles, in order, each in the first gap it fits.

```ts
import { GridListModule } from '@durusu/ui/grid-list';
```

```html
<durusu-grid-list aria-label="Places to visit">
    <durusu-grid-tile colspan="2" rowspan="2">
        <img gridTileMedia src="nakuru.jpg" alt="Flamingos on Lake Nakuru at dawn" />
        <durusu-grid-tile-caption>
            <span gridTileTitle>Lake Nakuru</span>
            <span gridTileSubtitle>Rift Valley</span>
        </durusu-grid-tile-caption>
    </durusu-grid-tile>
    <durusu-grid-tile>…</durusu-grid-tile>
</durusu-grid-list>
```

It is a layout of tiles, not a data grid. For rows of records to read across, use the table.

## Anatomy

| Part                                      | What it is                                                                                 |
| ----------------------------------------- | ------------------------------------------------------------------------------------------ |
| `durusu-grid-list`                        | The grid.                                                                                  |
| `durusu-grid-tile`                        | One cell, or a block of them.                                                              |
| `[gridTileMedia]`                         | The image or preview, first in the tile: an `img`, `video`, `picture` or element.          |
| `durusu-grid-tile-caption`                | Under the media: the title over supporting text, then anything else at its end.            |
| `[gridTileTitle]`                         | The caption's title, in `label-medium`: one line, cut short if long.                       |
| `[gridTileSubtitle]`                      | The supporting text under it, in `body-small`, quieter: one line.                          |
| `a[gridTileLink]`, `button[gridTileLink]` | The link or button the tile stands for. See [Tiles that are links](#tiles-that-are-links). |

## `<durusu-grid-list>`

| Input                           | Default                                  | What it does                                                                                                        |
| ------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `cols`                          | `4`                                      | The columns. They collapse on a narrow list: see [Columns](#columns). With `minColumnWidth`, the most there may be. |
| `minColumnWidth`                | config, none                             | The narrowest a column may be, a CSS length or pixels: as many columns as fit.                                      |
| `mediaRatio`                    | config, the `media-ratio` token, `4 / 3` | The ratio of every tile's media, width to height: `'4:3'`, `'16/9'` or a number.                                    |
| `gap`                           | the `gap` token, 16px                    | Between tiles, across and down: a CSS length or pixels.                                                             |
| `dense`                         | config, `false`                          | Later tiles fill the gaps spans leave earlier on. See [Filling the gaps](#filling-the-gaps).                        |
| `selectable`                    | config, `false`                          | The tiles are options that a click or Space selects. See [Selection](#selection).                                   |
| `role`                          | config, `list`                           | `list`: a list of tiles, each a list item. `none`: a layout only.                                                   |
| `aria-label`, `aria-labelledby` | none                                     | The list's name, put on the element inside that holds the tiles.                                                    |

| Output            | Emits                                                                        |
| ----------------- | ---------------------------------------------------------------------------- |
| `selectionChange` | `GridListSelectionChange`: a tile's `value`, and whether it is now selected. |

| Member            | What it is                                                                   |
| ----------------- | ---------------------------------------------------------------------------- |
| `columns()`       | The columns it has now, as laid out at its width.                            |
| `tiles()`         | Its tiles, in order. The tiles of a list inside one of them are that list's. |
| `selectedTiles()` | Its selected tiles, in order.                                                |
| `selectAll()`     | Selects every tile that is not disabled.                                     |
| `deselectAll()`   | Deselects every tile that is not disabled.                                   |

`exportAs: 'durusuGridList'`, so a template can read `#photos="durusuGridList"` and show `photos.columns()`.

## Columns

A list has four columns unless `cols` says otherwise. They collapse on a narrow list: below a width of 48rem it shows two at most, and below 24rem one. The width is the list's own, read by a container query, so a list in a sidebar collapses as one on a phone does, with no breakpoints to set. The two widths are the Sass settings `$collapse-to-two` and `$collapse-to-one` of `_grid-list-tokens.scss`, not tokens: a container query can't read a custom property.

With `minColumnWidth` the list has as many columns as fit, each at least that wide, and an explicit `cols` caps them:

```html
<!-- As many as fit, each at least 12rem, never more than 4. -->
<durusu-grid-list minColumnWidth="12rem" cols="4">…</durusu-grid-list>

<!-- As many as fit, however many that is. -->
<durusu-grid-list minColumnWidth="12rem">…</durusu-grid-list>
```

The columns are counted from the tracks the browser lays out, once rendered and again whenever the list resizes, so `columns()`, the tiles' spans and the media's heights follow the width.

## Tiles

`<durusu-grid-tile>`:

| Input      | Default     | What it does                                                           |
| ---------- | ----------- | ---------------------------------------------------------------------- |
| `colspan`  | `1`         | The columns it spans: a whole number, at least one.                    |
| `rowspan`  | `1`         | The rows it spans. Its media grows to fill them.                       |
| `selected` | `false`     | Whether it is selected, in a selectable list. Two-way: `[(selected)]`. |
| `disabled` | `false`     | Whether a person can't select it, in a selectable list.                |
| `value`    | `undefined` | What it stands for, given back in the list's `selectionChange`.        |

A tile spanning more columns than the list has now spans them all. Spanning more than `cols` itself is a mistake, said in development; narrowing as the list collapses is expected.

**Media.** `[gridTileMedia]` comes first, whatever its place in the markup. In a list, its height is a column's width at the list's ratio, so every one-by-one tile's media is the same shape and the media of a row lines up whatever the captions hold. A tile that spans columns keeps one row's height; one that spans rows fills them. An image covers its box, cropped to it (`media-object-fit`), on a `surface-strong` placeholder while it loads. Keep one ratio per list.

**Without media.** A tile without media is its caption, or whatever it holds, such as a panel with a heading.

## Tiles that are links

Put `gridTileLink` on the `<a>` or `<button>` the tile stands for, usually its title:

```html
<durusu-grid-tile>
    <img gridTileMedia src="nakuru.jpg" alt="" />
    <durusu-grid-tile-caption>
        <a gridTileTitle gridTileLink href="/guides/nakuru">Lake Nakuru</a>
        <span gridTileSubtitle>Guide · Rift Valley</span>
        <button durusuIconButton size="small" aria-label="Save Lake Nakuru">…</button>
    </durusu-grid-tile-caption>
</durusu-grid-tile>
```

Its target stretches over the whole tile, so a click anywhere on it follows the link, while the link's name stays its own text rather than everything in the tile. Under the pointer the tile shows a state layer over its media, and with the keyboard a 2px `primary` ring around the tile, 2px outside it. Anything else in the caption stays a target of its own, above the link's.

## Selection

`selectable` makes the list a multi-select `listbox`, each tile an `option` with a checkbox at its top-start corner. A selected tile's checkbox is checked and its media has a 2px `primary` edge.

```html
<durusu-grid-list selectable aria-label="Photos to share" (selectionChange)="said($event)">
    @for (photo of photos; track photo.id) {
    <durusu-grid-tile [value]="photo.id" [(selected)]="photo.chosen">…</durusu-grid-tile>
    }
</durusu-grid-list>
```

| Key           | Does                                                        |
| ------------- | ----------------------------------------------------------- |
| Right, Left   | Moves to the next or previous tile, mirrored right to left. |
| Down, Up      | Moves a row down or up, in the same column.                 |
| Home, End     | Moves to the first or last tile.                            |
| Space, Enter  | Selects or deselects the tile.                              |
| Ctrl+A, Cmd+A | Selects every tile, or none when all are selected.          |

One tile takes Tab: the last one moved to, else the first selected, else the first. Keys pressed in a field or button inside a tile are left to it, and so are its clicks. Held down, Space selects once. When the focused tile goes, focus passes to the next one. A disabled tile stays in the arrow keys' path, announced as unavailable, faded to `opacity-disabled-content`. A tile in a selectable list is an option that a click selects, so it holds no `gridTileLink`; development warns of one.

## Filling the gaps

In order, a tile too wide for what is left of a row starts the next one, and leaves a gap. `dense` lets later tiles fill those gaps: tighter, but out of their order on screen. A screen reader and the Tab key still follow the page's order, and a selectable list's Up and Down move by the column count in that order, so on screen it no longer matches (WCAG 1.3.2, 2.4.3). Use `dense` where the order means nothing, as in a wall of thumbnails; never for steps, rankings or anything read in sequence.

## Accessibility

- **A list, by default.** The tiles are a `list` of `listitem`s, so a screen reader says how many there are. The role and the name go on the element that holds the tiles, inside the host: name the list with `aria-label` or `aria-labelledby` on `durusu-grid-list`.
- **A layout, when it is one.** A dashboard's panels, each with its own heading, are not a list of things: `role="none"`.
- **A listbox, when selectable.** `aria-multiselectable`, each tile an `option` with `aria-selected`, and `aria-disabled` when disabled. The checkbox is drawn, not a control: the tile is the control.
- **Text alternatives.** Media that says something has an `alt`; media beside a title that says it all has `alt=""`.
- **Order.** DOM order is visual order, in either direction, unless `dense`.
- **Direction.** Right to left, the first tile is at the right, each checkbox at its top-right corner and each caption's end at its left, with nothing set.
- **Forced colours.** The state layer is not drawn, the media has an edge, and a selected tile's edge is `Highlight`.

## Configuration

```ts
provideGridListConfig({ minColumnWidth: '14rem', mediaRatio: '16:9' });
```

| Option           | Default  | What it sets                                      |
| ---------------- | -------- | ------------------------------------------------- |
| `minColumnWidth` | `null`   | As many columns as fit, each at least this wide.  |
| `mediaRatio`     | `null`   | The media's ratio; `null` leaves it to the token. |
| `dense`          | `false`  | Whether later tiles fill the gaps.                |
| `selectable`     | `false`  | Whether the tiles are options.                    |
| `role`           | `'list'` | `list` or `none`.                                 |

Provide it at bootstrap, or in a component's `providers` for its part of the page. Nested providers merge over the ones above them, and a list's own inputs win over both.

## Theming

Tokens are `--duc-grid-list-*`, set on a scope around the list, or through `grid-list-overrides()` from `@durusu/ui`, which fails the build on an unknown name:

```scss
@use '@durusu/ui' as durusu;

.mosaic {
    @include durusu.grid-list-overrides(
        (
            gap: 2px,
            tile-border-radius: 0px
        )
    );
}
```

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

The title's and subtitle's type roles are the Sass settings `$title-type-role` and `$subtitle-type-role`. The list's `gap` and `mediaRatio` inputs win over their tokens. The grid list has no size. The checkbox is the checkbox's own drawing, so theming the checkbox themes it too.
