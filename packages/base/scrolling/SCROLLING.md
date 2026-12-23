# Durusu Base — Scrolling

`@durusu/base/scrolling` renders long lists by rendering only the items in view, and helps with scrolling containers in general:

- **`durusu-virtual-scroll-viewport`** and **`*durusuVirtualFor`**: virtual scrolling, where a list of thousands of items keeps a few dozen in the DOM.
- **`itemSize`**: the fixed-size strategy, for items that all have the same size.
- **`durusuVirtualScrollingElement`** and **`scrollWindow`**: let an ancestor, or the window, scroll for the viewport.
- **`durusuScrollable`**: scrolls and measures an element from any edge, the same way in both layout directions.

## Virtual scrolling

```html
<durusu-virtual-scroll-viewport itemSize="48" class="people">
  <div class="person" *durusuVirtualFor="let person of people()">{{ person.name }}</div>
</durusu-virtual-scroll-viewport>
```

```css
.people {
  height: 480px;
}
```

The viewport needs a size along its scrolling axis, from a stylesheet or its layout, as the number of items rendered depends on it. Every item must be `itemSize` pixels along that axis.

The viewport renders the items in view and a buffer around them. A spacer behind them is sized for every item, so that the scrollbar covers the whole list, and the rendered items are moved with a transform to where they belong.

### The viewport

| Input         | Default      | What it does                                                     |
| ------------- | ------------ | ---------------------------------------------------------------- |
| `orientation` | `'vertical'` | The direction it scrolls in: `'vertical'` or `'horizontal'`.     |
| `appendOnly`  | false        | Whether items stay rendered once they have scrolled out of view. |

`scrolledIndexChange` emits the index of the first visible item when it changes. It is a real
output, so `outputToObservable` works with it.

| Method                              | What it does                                                |
| ----------------------------------- | ----------------------------------------------------------- |
| `scrollToIndex(index, behavior?)`   | Scrolls to an item.                                         |
| `scrollToOffset(offset, behavior?)` | Scrolls to an offset, in pixels, from the viewport's start. |
| `measureScrollOffset(from?)`        | Measures how far it is scrolled, from an edge.              |
| `getRenderedRange()`                | Gets the range of items rendered.                           |
| `getDataLength()`                   | Gets the number of items.                                   |
| `checkViewportSize()`               | Measures again, for a size change nothing reported.         |

The viewport measures itself after it first renders, and again when it is resized. It listens through the shared resize observer, or for the window's `resize` where there is none. Scroll events are gathered into one update a frame.

`appendOnly` keeps every row rendered once it has been, and never offsets the rows. Use it for rows that are expensive to create again, at the cost of a DOM that grows as the user scrolls.

In a right-to-left layout, a horizontal viewport mirrors its offset, and a vertical one is left as it is. A change of direction or orientation takes effect at once, without waiting for a scroll.

### The repeater

`*durusuVirtualFor` takes the same context as `@for`: `index`, `count`, `first`, `last`, `even` and `odd`, all for the item's place in the whole list, not in the rendered part.

```html
<div
  *durusuVirtualFor="let person of people(); track: byId; templateCacheSize: 40; let position = index"
>
  {{ position + 1 }}. {{ person.name }}
</div>
```

```ts
readonly byId = (_index: number, person: Person) => person.id;
```

| Option              | Default | What it does                                                      |
| ------------------- | ------- | ----------------------------------------------------------------- |
| `track`             | none    | Gets an item's key, so that views follow their items.             |
| `templateCacheSize` | 20      | Views kept for reuse when fewer items are rendered. 0 keeps none. |

Without `track`, views are reused by position: the view at a place shows whichever item lands there, so a scroll moves no DOM at all. That is the cheapest way to scroll, but the DOM's own state, such as focus, an open menu or an input not yet committed, stays with the place and not the item.

Give `track` whenever rows have state of their own. Views are then matched to items by key:

- A view whose item is still in range keeps its DOM, where it is or moved.
- A view whose item has gone is reused for a new item, where it is.
- Only a new item with no view to reuse takes one from the cache, or creates one.

Keys must be unique in the rendered range. In development, duplicates log a warning, because they would reuse the wrong rows.

A viewport takes one repeater. When the repeater is destroyed, the viewport sizes itself for no items, and another repeater can attach.

### The fixed-size strategy

`itemSize` gives the viewport the fixed-size strategy.

| Input         | Default | What it does                                                       |
| ------------- | ------- | ------------------------------------------------------------------ |
| `itemSize`    | 20      | The size of each item, in pixels.                                  |
| `minBufferPx` | 100     | The least rendered beyond the viewport, in pixels, before more is. |
| `maxBufferPx` | 200     | How much is rendered beyond the viewport, in pixels, when more is. |

When less than `minBufferPx` is rendered beyond an edge, the strategy renders up to `maxBufferPx` more, so that rendering happens in chunks rather than on every scroll. Sizes that cannot be used are clamped: an item size to 1px, and buffers to 0. A `maxBufferPx` below `minBufferPx` throws in development, and is raised to `minBufferPx` in production.

When the list shrinks below the rendered range, the strategy works out the first visible item again against the new length. When the viewport shrinks, the rendered range stays until it next grows, so it is bounded by the tallest viewport seen.

### Other strategies

A strategy is a `VirtualScrollStrategy`, provided with `provideVirtualScrollStrategy()` on the
viewport or above it:

```ts
providers: [provideVirtualScrollStrategy(() => new VariableSizeStrategy())];
```

Each viewport needs a strategy of its own, so the factory is called in the viewport's injector, and may `inject()` what it needs. The viewport calls the strategy as it is scrolled, resized and given data, and the strategy calls `setRenderedRange`, `setRenderedContentOffset` and `setTotalContentSize` back. The fixed-size strategy, `FixedSizeVirtualScrollStrategy`, can be created directly for code that provides its own. A viewport with no strategy throws, saying so.

## Scrolling containers

By default, the viewport scrolls itself. When the list is part of a larger panel that scrolls, mark the panel:

```html
<section durusuVirtualScrollingElement class="panel">
  <h2>Team</h2>
  <durusu-virtual-scroll-viewport itemSize="48">
    <div *durusuVirtualFor="let person of people()">{{ person.name }}</div>
  </durusu-virtual-scroll-viewport>
</section>
```

The viewport then measures its scroll from where it starts in the panel, so `scrollToIndex(0)` scrolls to the first item, below the heading, not to the top of the panel.

A component that scrolls for the viewports inside it, as the scroll area does, extends `VirtualScrollable` and provides itself with `provideVirtualScrollable()`:

```ts
@Component({
  selector: "app-panel",
  providers: [provideVirtualScrollable(() => Panel)],
})
export class Panel extends VirtualScrollable {
  // …
}
```

To scroll with the page, use `scrollWindow`:

```html
<durusu-virtual-scroll-viewport scrollWindow itemSize="48">…</durusu-virtual-scroll-viewport>
```

## Scrollable

`durusuScrollable` marks an element as a scrolling container. The viewport and the containers above are built on it.

```ts
readonly scrollable = viewChild.required(Scrollable);

this.scrollable().scrollTo({ end: 0, behavior: 'smooth' });
this.scrollable().measureScrollOffset('bottom');
```

- **`scrollTo(options)`** takes offsets from any edge: `top` or `bottom`, and one of `left`, `right`, `start` and `end`. `left` and `right` are the physical sides, and `start` and `end` follow the layout direction.
- **`measureScrollOffset(from)`** measures how far the element is scrolled from an edge, read the same way. Whatever `scrollTo` sets, it reads back.
- **`elementScrolled()`** gives the listeners called each time the element scrolls. They are removed when the directive is destroyed.

In a right-to-left layout, browsers report `scrollLeft` as 0 at the right edge and negative towards the left. Both methods expect that, so code that uses them never deals with it. The layout direction comes from `getDirection`, so a plain `dir="rtl"` attribute is all it needs. Where the element has no `scrollTo`, the scroll offsets are set directly.

## The nearest scrolling ancestor

`scrollableAncestor(element, options?)` gives the nearest ancestor whose overflow lets it scroll, or `null`. The drag and drop auto scroll, the table and the toolbar use it.

| Option        | Default  |                                                                 |
| ------------- | -------- | --------------------------------------------------------------- |
| `axis`        | `'both'` | `'block'`, `'inline'`, or `'both'` for either.                  |
| `includeSelf` | `false`  | Whether the element itself counts.                              |
| `overflowing` | `false`  | Whether the ancestor must have content past its edge right now. |

## A row into view in its list

`scrollIntoList(row, list, options?)` scrolls a row into view in the list that scrolls it, and moves nothing else: no page and no panel around the list, as `scrollIntoView()` would. The listbox, the calendar's month and year lists, and the time lists of the datepicker and the timepicker use it.

| Option   | Default |                                                                          |
| -------- | ------- | ------------------------------------------------------------------------ |
| `center` | `false` | Whether to centre the row. Otherwise the list moves no more than needed. |
| `inset`  | `0`     | Pixels kept clear at the list's top and bottom, such as its padding.     |

## Styling

| Class                                                    | On                                          |
| -------------------------------------------------------- | ------------------------------------------- |
| `dub-virtual-scroll-viewport`                            | the viewport                                |
| `dub-virtual-scroll-orientation-vertical`, `-horizontal` | the viewport, for its orientation           |
| `dub-virtual-scrollable`                                 | the element that scrolls for the viewport   |
| `dub-virtual-scroll-content-wrapper`                     | the wrapper the rendered items are moved in |
| `dub-virtual-scroll-spacer`                              | the element sized for every item            |

The scrolling element turns off scroll anchoring and smooth scrolling, which would throw off the measurements. When the repeated elements are list items or table rows, their `<ul>`, `<ol>`, `<dl>` or `<table>` is rendered inside the viewport, and its padding, margin and border along the scrolling axis are removed for the same reason.
