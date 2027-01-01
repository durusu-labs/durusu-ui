# Durusu UI — Paginator

`<durusu-paginator>` moves through a long list or table a page at a time. You give it the total, the page size and the current page. It shows a row of buttons, the previous and next steps either side of the numbered pages, and a "10 per page" select beside it. The range, "21–30 of 248", steps to the first and last pages, words for the steps, and a "Go to [ ] page" field are there to turn on.

```html
<!-- Chevrons, the pages, and "10 per page". -->
<durusu-paginator [length]="248" [(pageIndex)]="page" [(pageSize)]="size" />

<!-- "Previous 1 2 3 4 5 Next", then "Go to [ 3 ] page". -->
<durusu-paginator [length]="50" [(pageIndex)]="page" [pageSizeOptions]="[]" stepLabels showGoTo />
```

```ts
import { Paginator } from '@durusu/ui/paginator';

readonly page = signal(0);
readonly size = signal(10);
```

Import the standalone `Paginator`, or `PaginatorModule` for an NgModule.

Put it at the end of a table, aligned to the end. Below about three pages, show everything, or a "Load more" button, instead.

## Anatomy

In order, start to end:

| Part                             | Shown                          | Input                            |
| -------------------------------- | ------------------------------ | -------------------------------- |
| Range, "21–30 of 248"            | no                             | `showRange`                      |
| Previous and next steps          | always                         |                                  |
| … with numbered pages, and gaps  | by default                     | `showPages`                      |
| … with first and last steps      | no                             | `showFirstLast`                  |
| … the steps as words, "Previous" | no: chevrons                   | `stepLabels`                     |
| Page-size select, "10 per page"  | when it has more than one size | `pageSizeOptions`; `[]` hides it |
| "Go to [ ] page" field           | no                             | `showGoTo`                       |

The steps and the pages are one grouped set of outlined buttons: each draws the top, the bottom and the one divider before it, and the last the outer end, so no two lines overlap. Only the group's outer corners are round. The current page is a filled button, `primary` with `on-primary`, its number bold, and the divider after it takes its fill. A step that does nothing at an end keeps the edge; a disabled paginator fades every line. The select and the page field beside them are outlined fields, as everywhere, so that the buttons and the fields match.

The parts sit in a row at the end of the line and wrap on a narrow screen. Lay them out otherwise with `justify-content` on the paginator: `center` under search results, `space-between` across a table's footer.

The steps and the pages are Durusu buttons, medium and `outlined`, the current page `filled`. The page-size select is a Durusu select, and the page field a Durusu input, each in a field.

## `<durusu-paginator>`

| Input                                                  | Type       | Default                      | Notes                                                         |
| ------------------------------------------------------ | ---------- | ---------------------------- | ------------------------------------------------------------- |
| `length`                                               | `number`   | `0`                          | Items in all. A whole number of 0 or more.                    |
| `pageIndex`                                            | `number`   | `0`                          | Two-way. From 0. Shown within the pages there are.            |
| `pageSize`                                             | `number`   | config → `10`                | Two-way. The select changes it.                               |
| `pageSizeOptions`                                      | `number[]` | config → `[10, 25, 50, 100]` | The current size is always offered too.                       |
| `showPages`                                            | `boolean`  | config → `true`              | See [Anatomy](#anatomy).                                      |
| `showRange`, `showFirstLast`, `stepLabels`, `showGoTo` | `boolean`  | config → `false`             | See [Anatomy](#anatomy).                                      |
| `siblingCount`                                         | `number`   | config → `1`                 | Page buttons on either side of the current one.               |
| `boundaryCount`                                        | `number`   | config → `1`                 | Page buttons always shown at each end.                        |
| `disabled`                                             | `boolean`  | `false`                      | Disables every control.                                       |
| `aria-label`                                           | `string`   | the labels' `paginator`      | Names the landmark, where a page has more than one paginator. |

| Output | Payload     | Notes                                                 |
| ------ | ----------- | ----------------------------------------------------- |
| `page` | `PageEvent` | `{ pageIndex, previousPageIndex, pageSize, length }`. |

`(page)` fires when the user moves, when one of the methods does, or when a shorter collection moves the paginator back to its last page; never for a `pageIndex` or `pageSize` you set. It is where to fetch a page from a server.

| Member                                                      | Notes                                    |
| ----------------------------------------------------------- | ---------------------------------------- |
| `firstPage()`, `previousPage()`, `nextPage()`, `lastPage()` |                                          |
| `goToPage(index)`                                           | From 0, kept within the pages there are. |
| `changePageSize(size)`                                      | Keeps the first item shown in view.      |
| `pageCount`                                                 | Signal: pages in all, 0 with no items.   |
| `hasPreviousPage`, `hasNextPage`                            | Signals.                                 |

`exportAs: 'durusuPaginator'`. The methods are the program's: they move a disabled paginator too.

## Behaviour

- **The current page stays in range.** A `pageIndex` past the last page, or a `length` that shrinks below it, moves to the last page: `pageIndex` is written back and `(page)` fires, so that a server request follows. With no items, as while the first page loads, the page is kept. To start a new filter at the first page, set `pageIndex` to 0 with it.
- **A new page size keeps the first item in view.** From items 21–30, a size of 25 shows items 1–25, which holds item 21.
- **The numbered pages keep their length.** They show the first and last pages, the current one and one neighbour on each side, and a gap for the rest. There are always as many slots, `2 × boundaryCount + 2 × siblingCount + 3`, so that the steps do not move under the pointer, and every slot, a gap's too, is as wide as the widest page. A gap that would stand for one page shows that page instead.
- **A page is at least as wide as it is tall.** A longer number, from page 100, widens it, and every slot with it, so that the row's width holds as the numbers change.
- **The numbers slide on a move.** From page 19 to 20 the row shifts by a page: the numbers slide to their new places and a page coming in fades in, so that the move reads as one, not a jump. A resize or a new length redraws without it. Reduced motion shortens it, and motion turned off app-wide removes it, through the motion tokens.
- **The row fits its place.** Where it is too narrow, it drops neighbours, then the pages at the ends, down to the current page between two gaps, then the current page alone. Steps shown as words turn to chevrons where the words don't fit, and keep their names.
- **A typed page keeps to the pages there are.** Type 99 of 24 and press Enter: it goes to 24, and the field shows 24. Anything but a whole number leaves the page as it was, and the field shows it again.
- **The length is known.** A collection of unknown length, "next" until there is no more, is not this component's: give it the length, or an estimate, as it grows.

## Accessibility

- The paginator is a `navigation` landmark, named by the labels or by `aria-label`. Give each paginator on a page a name of its own.
- The range is a `status`: assistive technology reads the new range as the page changes. With the range hidden, an unseen status reads the `currentPage` label, "Page 3 of 24", instead.
- The numbered pages are a list. The current one is marked `aria-current="page"`, and each is named "Page 3". The gaps are hidden from assistive technology.
- As chevrons, the steps are named by the labels, "Previous page", with the name as a tooltip too. As words, "Previous", the word begins the same name.
- At an end the steps stay focusable, marked `aria-disabled`, so that pressing Next to the last page does not drop keyboard focus to the page.
- The select is named by the `pageSize` label, "Items per page", and each size reads "10 per page". The words either side of the page field name it together: "Go to page".
- When a page of content replaces the last, move focus to its heading, given `tabindex="-1"`, as a new page would. The search example does.
- Right to left, the row and the chevrons mirror. The range takes the direction of its own words.
- Forced colours draw every button's edge, as buttons do, and the current page in `SelectedItem`.
- Printed, the range stays; the controls, which do nothing on paper, go.

## Configuration and labels

```ts
providers: [
    providePaginatorConfig({ pageSizeOptions: [20, 50, 100], pageSize: 20, stepLabels: true }),
    providePaginatorLabels({
        pageSizeOption: (size) => `${size} par page`,
        previousStep: 'Précédent',
        previousPage: 'Page précédente',
        nextStep: 'Suivant',
        nextPage: 'Page suivante'
    })
];
```

| Setting                                                | Default             |
| ------------------------------------------------------ | ------------------- |
| `pageSize`                                             | `10`                |
| `pageSizeOptions`                                      | `[10, 25, 50, 100]` |
| `showPages`                                            | `true`              |
| `showRange`, `showFirstLast`, `stepLabels`, `showGoTo` | `false`             |
| `siblingCount`, `boundaryCount`                        | `1`                 |

| Label                                               | Default              |
| --------------------------------------------------- | -------------------- |
| `paginator`                                         | Pagination           |
| `pageSize`, the select's name                       | Items per page       |
| `pageSizeOption(size)`                              | 10 per page          |
| `firstPage`, `previousPage`, `nextPage`, `lastPage` | First page, …        |
| `firstStep`, `previousStep`, `nextStep`, `lastStep` | First, Previous, …   |
| `goTo`                                              | Go to                |
| `goToSuffix(pageCount)`                             | page                 |
| `page(n)`                                           | Page n               |
| `range(range)`                                      | 21–30 of 248; 0 of 0 |
| `currentPage(range)`                                | Page 3 of 24         |

`range` and `currentPage` take a `PageRange`, `{ first, last, length, page, pageCount }`, counted from 1, so that a label can word the range as items or as pages: `` ({ page, pageCount }) => `Page ${page} of ${pageCount}` ``.

Each provider layers over its ancestors'. Labels are merged one by one, so that a nearer provider that changes one keeps the rest of an ancestor's language.

## Size

There is no `size` input. The steps and pages are medium buttons, 2.5rem, 40px, whatever the buttons' config. The select and the page field are fields, level with the buttons.

## Theming

```scss
@use '@durusu/ui' as durusu;

.brand {
    @include durusu.paginator-overrides(
        (
            border-radius: durusu.token(radius-full),
            current-page-background-color: durusu.token(secondary),
            current-page-text-color: durusu.token(on-secondary)
        )
    );
}
```

`paginator-overrides()` validates its tokens: a name it does not know fails the build. The paginator's own tokens set the gaps, the buttons' shape, its text and the pages' colours, which it passes to its buttons and fields through their tokens. The buttons take `button-overrides()` beyond that, and the fields `field-overrides()`.

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

The buttons' edges are the outlined button's, `outline`. Hover and press lay the buttons' state layer, focus draws their 2px `primary` ring, and disabled is the buttons' own.
