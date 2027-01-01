# Durusu UI — Virtual list

A list of any length that renders only the rows in view: ten items or a million cost the page the same few dozen rows. Every row is the same size, `2.5rem` unless given, and the list places rows by that number. Put it in a `durusu-scroll-area`, which scrolls it under the scroll area's scrollbars and brings its shadows, `stickToBottom`, `reachedBottom`, its name and its keyboard reach.

```ts
import { ScrollArea } from '@durusu/ui/scroll-area';
import { VirtualList, VirtualListItem, VirtualListLoadingIndicator } from '@durusu/ui/virtual-list';
```

```html
<durusu-scroll-area class="h-96" aria-label="Contacts" (reachedBottom)="loadMore()">
    <durusu-virtual-list [items]="contacts()" [loading]="loading()" aria-label="All contacts">
        <ng-template virtualListItem [virtualListItemOf]="contacts()" let-contact>
            {{ contact.name }}
        </ng-template>
    </durusu-virtual-list>
</durusu-scroll-area>
```

Or, for an NgModule, `VirtualListModule`: `durusu-virtual-list`, `virtualListItem` and `virtualListLoadingIndicator`, each standalone too. Pair it with `ScrollAreaModule`.

Use it above a few hundred rows. Below that, render everything with `@for`: find-in-page, the browser's own keyboard reach and rows of any height come with it.

## Anatomy

- **viewport**: the scroll container, the scroll area's or the list's own.
- **spacer**: sets the full scroll length, every row's size together.
- **content**: the rendered window, translated into place.
- **row**: a box of the item size holding the consumer's template, padded 16px at its sides, in `body-medium` `on-surface`, with an `outline-subtle` hairline after it. The last row of the list has none.

## API

`durusu-virtual-list` (`exportAs: 'durusuVirtualList'`):

| Input                           | Type                          | Default               | Notes                                                                                                                                                                                       |
| ------------------------------- | ----------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `items`                         | `readonly (T \| undefined)[]` | `[]`                  | The items. Replace the array to change them, as for `@for`. An `undefined` entry is an item not loaded yet: a placeholder row.                                                              |
| `itemSize`                      | `number \| string`            | config → `'2.5rem'`   | Every row's size along the list: its height, or its width when horizontal. A number of pixels, or text in `px` or `rem`.                                                                    |
| `trackBy`                       | `(item, index) => unknown`    | by position           | Keeps a row with its item, as `@for`'s `track`. Unset, a row is reused for whatever item scrolls into its place, which is cheapest. Give one when a row holds state, a checkbox or a field. |
| `orientation`                   | `'vertical' \| 'horizontal'`  | config → `'vertical'` | The axis the list runs along.                                                                                                                                                               |
| `total`                         | `number`                      | none                  | How many rows the list has, when `items` holds fewer. Rows past the items are placeholders, and a screen reader hears it as the size.                                                       |
| `loading`                       | `boolean`                     | `false`               | More items are on their way: the list is `aria-busy`, and one with no `total` shows `placeholderRows` placeholders after its items. The scroll position holds.                              |
| `placeholderRows`               | `number`                      | config → `3`          | Placeholder rows after the items while loading.                                                                                                                                             |
| `role`                          | `'list' \| 'feed' \| 'none'`  | config → `'list'`     | `list`, of `listitem`s; `feed`, of `article`s, for a list that loads more as it is read; `none`, for rows that bring their own roles.                                                       |
| `buffer`                        | `number`                      | config → `5`          | Rows kept rendered beyond each edge of the view. When fewer are left, twice as many are rendered at once, so rendering comes in chunks.                                                     |
| `aria-label`, `aria-labelledby` | `string`                      | none                  | Name the list. The scroll area round it takes its own.                                                                                                                                      |

| Output                | Type             |                                                                                                                                                                                                                                         |
| --------------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rangeChange`         | `{ start, end }` | The rows rendered, `end` exclusive: load the items in them, for data the page fetches as it is scrolled to. Said once as the list first renders. Holes below `total` are in it; the placeholders after the items while loading are not. |
| `scrolledIndexChange` | `number`         | The first row in view.                                                                                                                                                                                                                  |

| Method                              |                                                                                                                                                                  |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scrollToIndex(index, behavior?)`   | Scrolls a row to the start of the view. Content of the scroll area's own above the list is allowed for: index 0 is the list's first row, not the scroller's top. |
| `scrollToOffset(offset, behavior?)` | Scrolls to a distance from the list's start, in pixels.                                                                                                          |

`ng-template[virtualListItem]`: a row's template. Its context is `@for`'s: the item as `$implicit`, `index`, `count` (`total` when given), `first`, `last`, `even`, `odd`. Give it the items with `[virtualListItemOf]`, and under `strictTemplates` `let-contact` is typed as one of them. It changes nothing at run time.

`ng-template[virtualListLoadingIndicator]`: a placeholder row's template, given the `index` of the row whose place it holds. Unset, a placeholder is a skeleton line, in widths that vary from row to row so that it reads as text.

## Sizes

Every row is exactly the item size along the list, and boxed to it, so that a template cannot throw the arithmetic out: a row's height must equal the item size, or the scroll position drifts. A row lays its content out in a line, centred across it; its own element fills the width. Give a two-line row a larger item size, and lay it out to fill its box.

The list has no size input: it places rows by an exact number. For a denser list, pass a smaller `itemSize` from the component that owns it, and give the row template the same height. A `rem` size follows the root font size, so the rows grow with the reader's text.

The whole list is the rows times the item size. Browsers stop scrolling near 16 million pixels, Firefox lowest: keep the product under it, 400,000 rows of 40px. In development, a longer list warns.

## Patterns

- **Endless feed.** The scroll area's `(reachedBottom)` asks for the next page; set `loading` while it comes, and `role="feed"`.
- **Paged data of a known size.** Give `total`, and `items` with the pages loaded so far, holes as `undefined`. `(rangeChange)` names the rows rendered: load the pages they fall in. The rows not loaded are skeletons of the same size until their items arrive.
- **A log or a chat.** The scroll area's `stickToBottom` follows the newest row while you are at the bottom.
- **Content above the list.** A summary or a header inside the scroll area, before the list, scrolls with it; `scrollToIndex()` allows for it.
- **A row of cards.** `orientation="horizontal"`, with `itemSize` the card's width plus its gap. Give the list a height, by CSS: its rows are placed out of the flow, so it has none of its own, and each row is as tall as the list. The hairline stands at a row's inline end; theme `row-divider-color` to `transparent` for cards that bring their own edge.

## Accessibility

- A `list` of `listitem`s by default, or a `feed` of `article`s. Each row carries `aria-setsize` and `aria-posinset`, so a screen reader says "item 4,012 of 10,000" though only a few dozen exist. `total` gives the size; while more load and no total is given, the size is `-1`, unknown, as ARIA has it.
- Placeholder rows are `aria-hidden`, and the list is `aria-busy` while `loading`.
- The role and name are the list's alone: the host carries neither.
- Rows with focusable content, links or checkboxes, are the tab stops; the scroll area round the list is one only when nothing in it is. Focus moves through the rendered rows; give a long list a way to jump, as a letter index does, with `scrollToIndex()`.
- Views are recycled by position: do not keep state in a row's DOM, or give a `trackBy`.
- Find-in-page cannot see rows that are not rendered: offer a search.

## On its own

Without a scroll area round it, the list scrolls itself under a thin native scrollbar in the scroll area's colours: give it a height. Scroll handling is passive and coalesced to one update a frame either way.

## Configuration

```ts
providers: [provideVirtualListConfig({ role: 'feed', placeholderRows: 5 })];
```

| Config, `provideVirtualListConfig()` | Default      |
| ------------------------------------ | ------------ |
| `itemSize`                           | `'2.5rem'`   |
| `orientation`                        | `'vertical'` |
| `role`                               | `'list'`     |
| `buffer`                             | `5`          |
| `placeholderRows`                    | `3`          |

## Theming

```scss
@use '@durusu/ui' as durusu;

.compact-log {
    @include durusu.virtual-list-overrides((row-padding-inline: 0.5rem, row-divider-color: transparent));
}
```

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

The scrollbar tokens apply to a list on its own; in a scroll area, its scrollbars and shadows are the scroll area's tokens. Stable classes: `duc-virtual-list`, `--horizontal`, `--loading`; `__viewport`, `__row`, `__row--placeholder`, `__row--last`, `__placeholder`.
