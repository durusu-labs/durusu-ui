# Durusu UI — Table

A table of rows under column headers. On a native `<table>`, screen readers move through it cell by cell and announce each cell's column. You declare the columns, and the table renders a row for each item of `data`.

```html
<durusu-table-container aria-label="Products">
  <table durusuTable [data]="products" [trackBy]="byId">
    <durusu-text-column name="name" />
    <durusu-text-column name="stock" align="end" />
    <durusu-column name="price" align="end">
      <th *tableHeaderCell>Price</th>
      <td *tableCell="let row of products">{{ row.price | currency }}</td>
    </durusu-column>
  </table>
</durusu-table-container>
```

```ts
import {
  Column,
  Table,
  TableCell,
  TableContainer,
  TableHeaderCell,
  TextColumn,
} from "@durusu/ui/table";
```

Every piece is standalone: import the ones a template uses, or `TableModule` for all of them. The table shows rows in the order given. Sorting, filtering, paging and selecting are a `tableView`'s, given to the table as `[view]`, or yours, done to `data`. See [A view](#a-view).

The table is the look over `@durusu/base/table`, which holds its engine with no styles. Build a table with a look of your own on that.

## When to use

| For                                                  | Use                                                         |
| ---------------------------------------------------- | ----------------------------------------------------------- |
| Records compared across the same attributes          | a table                                                     |
| Records read one at a time, each with its own layout | a list or cards                                             |
| Two or three facts about one thing                   | a description list                                          |
| A layout of boxes                                    | CSS grid, never a table                                     |
| Cells edited in place, moved through with arrow keys | a data grid, not this (see [Accessibility](#accessibility)) |

## Anatomy

| Part          | Look                                                                                     |
| ------------- | ---------------------------------------------------------------------------------------- |
| Container     | Optional. An `outline-subtle` frame, `radius-xl`, that scrolls the table, with a footer. |
| Header row    | 36px, a `surface-subtle` wash, `label-medium` in `on-surface-muted`.                     |
| Body rows     | 40px, `body-small` in `on-surface`, a rule in `outline-subtle` under each one.           |
| Cells         | Padded 12px inline and 4px block. Taller content grows the row.                          |
| Hover         | An `on-surface` state layer at `opacity-hover`.                                          |
| Selected row  | A `primary` tint at `opacity-hover`. The text keeps its colour; the checkbox says it.    |
| Sorted header | Turns `on-surface`, with an arrow that turns for the direction.                          |
| Footer row    | The header's wash and type.                                                              |

There are no rules between columns. Figures in end-aligned columns use tabular numbers, so they line up digit under digit.

## The table

`table[durusuTable]` keeps native table layout and semantics. `<durusu-table>` renders `div`s with table roles, laid out as flex lines, for when a table element won't do. The same columns work in both.

| Input                | Type                                      | Default              | Notes                                                                                                                                          |
| -------------------- | ----------------------------------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `data`               | `readonly T[] \| null \| undefined`       | `[]`                 | A row per item, in this order.                                                                                                                 |
| `view`               | `TableView<T>`                            |                      | Rows filtered, sorted and paged, and their selection: the table shows its page. Wins over `data`. See [A view](#a-view).                       |
| `columns`            | `readonly string[]`, two-way              | all                  | The columns to show, in order. Left out: every declared column, in the order they register. An unknown name throws. A column picker writes it. |
| `trackBy`            | `(row, index) => unknown`                 | the row              | Row identity, for `@for`: an id keeps rows, and their focus, across new data objects.                                                          |
| `rowClass`           | `string \| string[] \| (row, index) => …` |                      | Classes for body rows.                                                                                                                         |
| `dividers`           | `'none' \| 'full'`                        | config → `'full'`    | The dividers between body rows.                                                                                                                |
| `striped`            | `boolean`                                 | config → `false`     | Shades every other data row. Detail rows don't count.                                                                                          |
| `fixedLayout`        | `boolean`                                 | `false`              | `table-layout: fixed`: widths from the first row, faster for long tables.                                                                      |
| `stickyHeader`       | `boolean`                                 | `false`              | Every header row sticks, stacked. See [Sticky](#sticky).                                                                                       |
| `stickyFooter`       | `boolean`                                 | `false`              | Every footer row sticks, stacked.                                                                                                              |
| `pinned`             | `(row, index) => boolean`                 |                      | Which data rows stick under the header, each under the pinned rows before it.                                                                  |
| `expanded`           | `(row, index) => boolean`                 |                      | Which rows show the `tableRowDetail` template under them.                                                                                      |
| `loading`            | `boolean`                                 | `false`              | Fades the rows, shows the `tableLoading` template, and sets `aria-busy`.                                                                       |
| `placeholderRows`    | `number`                                  | `0`                  | While loading, this many placeholder rows in place of the data and the loading template.                                                       |
| `rowCount`           | `number`                                  |                      | How many data rows there are in all, when the table shows some of them: sets `aria-rowcount`, and `aria-rowindex` on every row.                |
| `rowOffset`          | `number`                                  | `0`                  | The position in all the rows of the first one shown, from 0. A view sets both.                                                                 |
| `virtual`            | `boolean`                                 | `false`              | Renders only the rows in view. See [Virtual rows](#virtual-rows).                                                                              |
| `itemSize`, `buffer` | `number`                                  | `40`, `6`            | A virtual table's row height before one is measured, and the rows rendered beyond each edge.                                                   |
| `scrollContainer`    | `HTMLElement`                             | the nearest scroller | What a virtual table scrolls in.                                                                                                               |
| `resizableColumns`   | `boolean`                                 | `false`              | Every column can be resized, unless it says not.                                                                                               |
| `columnWidths`       | `Record<string, number>`, two-way         | `{}`                 | Widths in pixels, by column name. See [Resizing columns](#resizing-columns).                                                                   |

| Output         | Payload             | Notes                                                                                       |
| -------------- | ------------------- | ------------------------------------------------------------------------------------------- |
| `rendered`     | `number`            | After the rows render, with how many there are.                                             |
| `columnResize` | `ColumnResizeEvent` | A resize ended, once the pointer or the key let go: `{ column, width }`, `null` given back. |

`rows` is public and read-only: a signal of the rows shown.

The predicates, `expanded`, `pinned` and `rowClass`'s function, are asked again whenever the table is checked. Read signals in them: the table is `OnPush`, so a change to plain state is seen only when something checks the table.

A `role` on the host is kept: `role="grid"` names the cells `gridcell`. It adds no grid keyboard handling.

**Column order without `columns`.** A column joins the table when Angular creates it, so the default order is the order the columns register. A column inside `@if` or `@for` is created after its static siblings, so it joins last. List `columns` when the order matters.

## The container

`<durusu-table-container>` is the box a table scrolls in, framed as the design draws a table: an `outline-subtle` border, `radius-xl` corners, and a footer under the scrolling box for a paginator or a line of your own.

```html
<durusu-table-container aria-label="Orders" class="orders">
  <table durusuTable stickyHeader [view]="orders">
    …
  </table>
  <durusu-paginator
    [length]="orders.total()"
    [(pageIndex)]="orders.pageIndex"
  />
</durusu-table-container>
```

```scss
.orders {
  max-block-size: 30rem;
}
```

| Input             | Type     | Notes                                                                         |
| ----------------- | -------- | ----------------------------------------------------------------------------- |
| `aria-label`      | `string` | Names the scrolling box, which is then a `region`. Without a name it is none. |
| `aria-labelledby` | `string` | The same, by the id of a heading.                                             |

The name goes on the scrolling box, not the frame, so a screen reader names what it scrolls. While the table overflows, the box takes a tab stop, so a keyboard can reach and scroll it.

Its footer takes a `durusu-paginator`, or anything marked `tableContainerFooter`:

```html
<p tableContainerFooter>57 orders</p>
```

The box scrolls natively, by wheel, touch and keys, with thin scrollbars styled from the shared `scrollbar` tokens. Give the container a `max-block-size`, or make it a flex child with `flex: 1; min-block-size: 0`, to have it scroll. Sticky cells, virtual rows and row reordering find it as the nearest element that scrolls. Inside a card that already draws a frame, a plain `div` with `overflow: auto` does the same without a second frame.

## Columns

**`durusu-text-column`**: one value per cell.

| Input                 | Type                           | Default                        | Notes                                            |
| --------------------- | ------------------------------ | ------------------------------ | ------------------------------------------------ |
| `name`                | `string`, required             |                                | The column's name, and the property read.        |
| `headerText`          | `string`                       | config → the name, capitalised | `provideTextColumnConfig()` changes the default. |
| `value`               | `(row, name) => unknown`       | config → `row[name]`           | Formats the value.                               |
| `align`               | `'start' \| 'center' \| 'end'` | `'start'`                      | Header and cells. `end` for figures.             |
| `sticky`, `stickyEnd` | `boolean`                      | `false`                        | See [Sticky](#sticky).                           |

**`durusu-column`**: cells of your own. Put a template per cell inside it. The element is yours, with its classes, attributes and content.

| Input                 | Type                           | Default   | Notes                                            |
| --------------------- | ------------------------------ | --------- | ------------------------------------------------ |
| `name`                | `string`, required             |           | The column's name, for `columns`.                |
| `align`               | `'start' \| 'center' \| 'end'` | `'start'` | Every cell of the column, header and footer too. |
| `sticky`, `stickyEnd` | `boolean`                      | `false`   | See [Sticky](#sticky).                           |

```html
<durusu-column name="stock" align="end" sticky>
  <th *tableHeaderCell>Stock</th>
  <td *tableCell="let row of products; let i = index">{{ row.stock }}</td>
  <td *tableFooterCell>{{ total }}</td>
</durusu-column>
```

`of` gives the compiler the row type, so `row` is typed in strict templates. It is never read. The cell context also has `index`, `first`, `last`, `even`, `odd` and `count`. Use `td` and `th` in a `<table>`, and `div`s in a `<durusu-table>`.

Style cells with classes of your own. Alignment, stickiness and the rest of the table's look come from inputs: the classes the table puts on its own elements are its internals. One class is public: every cell of a column carries `duc-column-<name>`, a hook for styling a column you did not template yourself.

**`durusu-select-column`**: a checkbox per row, and one to select them all.

| Input                 | Type                               | Default                         | Notes                                                                             |
| --------------------- | ---------------------------------- | ------------------------------- | --------------------------------------------------------------------------------- |
| `selection`           | `SelectionModel<T>`                | the view's                      | From `@durusu/base/collections`. With neither, an error.                          |
| `rows`                | `readonly T[]`                     | the table's rows, or the view's | What select-all covers.                                                           |
| `rowLabel`            | `string \| (row, index) => string` | labels → `'Select row'`         | Each checkbox's name. Make it say which row: `row => 'Select ' + row.name`.       |
| `selectAllLabel`      | `string`                           | labels → `'Select all rows'`    |                                                                                   |
| `columnLabel`         | `string`                           | labels → `'Select'`             | The header's name without select-all, for screen readers, and in a column picker. |
| `showSelectAll`       | `boolean`                          | `true`                          | Disabled while there are no rows.                                                 |
| `name`                | `string`                           | `'select'`                      | The column's name, for `columns`.                                                 |
| `sticky`, `stickyEnd` | `boolean`                          | `false`                         |                                                                                   |

The checkboxes are `<durusu-checkbox>`: Space toggles one, Tab moves between them. A model that holds one row, `new SelectionModel(false)`, gets `<durusu-radio-button>`s instead, and no select-all: they share a name, so Tab reaches the chosen one and the arrow keys move the choice. Clicking elsewhere in a row selects nothing, so links and buttons in rows work as themselves. Select-all is checked when every covered row is selected, and mixed when some are.

**Every column**: text, your own, and a select column's fixed answers.

| Input                  | Type      | Default                        | Notes                                                        |
| ---------------------- | --------- | ------------------------------ | ------------------------------------------------------------ |
| `label`                | `string`  | the header text, else the name | Its name in a column picker and on its resize handle.        |
| `hideable`             | `boolean` | `true`                         | Whether a column picker may hide it. A select column: never. |
| `resizable`            | `boolean` | the table's `resizableColumns` | A select column: never.                                      |
| `minWidth`, `maxWidth` | `number`  | `48`, none                     | Its narrowest and widest, resized, in pixels.                |

## A view

`tableView()` turns all the rows into the rows to show: filtered by text and by a function, sorted, then paged, with a selection. Given to the table as `[view]`, the table shows its page, counts its total for assistive technology, sorts by its `sort` under `tableSort`, and its select column selects in its `selection`.

```ts
readonly orders = tableView<Order>({
    data: this.allOrders, // a signal, or a function reading signals
    pageSize: 25, // 0: one page of every row
    sort: { active: 'placed', direction: 'desc' },
    sortBy: { customer: (order) => order.customer.last },
    filterBy: ['id', 'customer'], // or (row, text) => boolean; unset: every value
    selectAll: 'filtered' // or 'page', the default
});
```

```html
<durusu-table-container aria-label="Orders">
  <table durusuTable tableSort [view]="orders" [trackBy]="byId">
    <durusu-select-column [rowLabel]="label" />
    …
  </table>
  <durusu-paginator
    [length]="orders.total()"
    [(pageIndex)]="orders.pageIndex"
    [(pageSize)]="orders.pageSize"
  />
</durusu-table-container>
```

| Member                                 | What it is                                                                                          |
| -------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `sort`                                 | A writable signal of the `SortState`. The sort headers write it.                                    |
| `filter`                               | A writable signal of the text: kept rows hold it, ignoring case and accents.                        |
| `where`                                | A writable signal of a row filter of your own, `null` for all.                                      |
| `pageSize`, `pageIndex`                | Writable signals, two-way with a paginator. A new sort, filter or size goes back to the first page. |
| `selection`                            | The `SelectionModel`: the one you gave, or a new one, multiple unless `'single'`.                   |
| `all`, `filtered`, `sorted`, `rows`    | Every row; those kept; those sorted, every page; the page.                                          |
| `total`, `pageCount`, `page`, `offset` | Rows kept; pages, at least one; the page shown; its first row's position.                           |
| `selectAllRows`                        | What select-all covers.                                                                             |
| `setPage(event)`, `clearFilters()`     | A paginator's event; no text and no `where`.                                                        |

Sorting compares numbers and dates by size, text in the locale's order with its numbers by size ("Item 2" before "Item 10"), and puts empty values last whichever way. Equal values keep their order. `compare` replaces it; `compareTableValues()` is the default, exported.

It all runs in the page. For rows a server sorts and pages, give the table the page it sent and `rowCount` the server's total, and keep the sort and the page in signals of your own.

## Sorting

`tableSort` on the table and `tableSortHeader` on a header cell put a `<button>` in the cell. Pressing it, by click, Space or Enter, asks for the next direction through `sortChange`. With a view, the view sorts. Without one, you sort the data and pass the state back.

```html
<table
  durusuTable
  tableSort
  [data]="sorted()"
  [sort]="sort()"
  (sortChange)="sort.set($event)"
>
  <durusu-column name="name">
    <th *tableHeaderCell tableSortHeader>Name</th>
    …
  </durusu-column>
</table>
```

| `tableSort`         | Type              | Default   | Notes                                                         |
| ------------------- | ----------------- | --------- | ------------------------------------------------------------- |
| `sort`              | `SortState`       | `NO_SORT` | `{ active, direction }`, direction `'asc'`, `'desc'` or `''`. |
| `sortStart`         | `'asc' \| 'desc'` | `'asc'`   | Where a newly pressed column starts.                          |
| `sortClearDisabled` | `boolean`         | `false`   | Cycle between the two directions only.                        |
| `sortDisabled`      | `boolean`         | `false`   | Every header.                                                 |
| `(sortChange)`      | `SortState`       |           | The state asked for.                                          |

| `tableSortHeader` | Type              | Default           | Notes                                                                  |
| ----------------- | ----------------- | ----------------- | ---------------------------------------------------------------------- |
| `tableSortHeader` | `string`          | the column's name | The name reported in `active`.                                         |
| `start`           | `'asc' \| 'desc'` | the sort's        |                                                                        |
| `clearDisabled`   | `boolean`         | the sort's        |                                                                        |
| `disabled`        | `boolean`         | `false`           | Plain text, no button. A sorted direction is still shown and reported. |
| `sortLabel`       | `string`          | labels → `'Sort'` | Describes the button (`aria-describedby`).                             |

The cell, not the button, carries `aria-sort`, so screen readers announce the direction as they enter the column. A sorted column's header turns `on-surface` and shows an arrow, up for ascending, turned for descending. An unsorted one shows a faint arrow under the pointer or the keyboard focus. In an end-aligned column the arrow goes before the text, so the text lines up with the figures below. Put an element marked `tableSortIcon` in the header cell to use your own icon.

Two headers with one name are reported to Angular's `ErrorHandler` once the render settles, so headers can swap names in one change.

Pure helpers for your own controls: `advanceSort`, `nextDirection`, `directionCycle`, `isSorted`, `ariaSortOf`.

## Rows

Header, body and footer rows come from the columns' templates. A footer row renders only when some shown column has a footer cell. Declare rows to change that:

```html
<!-- Two header rows: a spanning group above the column names. -->
<durusu-column name="inventory">
  <th *tableHeaderCell colspan="2">Inventory</th>
</durusu-column>
<durusu-header-row [columns]="['product', 'inventory']" />
<durusu-header-row [columns]="['name', 'stock', 'price']" />

<!-- A footer with its own columns. -->
<durusu-footer-row [columns]="['price']" sticky />
```

`durusu-header-row` and `durusu-footer-row` take `columns` (left out: the table's) and `sticky`. Declared rows replace the default one for their section.

**Rows of their own.** `*tableRow` renders the rows its `when:` matches from its own cells; the table supplies the row element. The first match wins, in declaration order.

```html
<ng-container *tableRow="let row of rows; when: isGroup">
  <th colspan="3">{{ row.group }}</th>
</ng-container>
```

Its cells are styled as the others but belong to no column. As an element, `<durusu-row [when]="fn" [columns]="[…]" />` gives the matching rows their own column list instead.

**Detail, loading, no data.**

```html
<ng-template tableRowDetail [tableRowDetailOf]="products" let-row>{{ row.notes }}</ng-template>
<ng-template tableLoading>Loading…</ng-template>
<ng-template tableNoData>Nothing matches.</ng-template>
```

The detail spans every column, under each row `expanded` says is open. The button that opens it is yours. Mark it `tableRowToggle` with its row, and it takes `aria-expanded`, and `aria-controls` pointing at the detail row while it shows:

```html
<td *tableCell="let order of orders">
  <button
    durusuButton="text"
    type="button"
    tableRowToggle
    [row]="order"
    (click)="toggle(order)"
  >
    …
  </button>
</td>
```

While `loading`, `placeholderRows` stands that many placeholder rows in for the data: a bar in each shown column, pulsing unless motion is reduced.

An empty table shows the `tableNoData` template in one row across the table. Put the action that adds the first row in it.

A `<th>` among the rows keeps its own role, so `<th scope="row">` is a row header.

## Reordering

`tableRowReorder` on the table and `tableRowDragHandle` on a control inside each row let rows be rearranged. The table reports where the row should go through `rowDrop`; you move it in `data`.

```html
<table
  durusuTable
  tableRowReorder
  [data]="steps()"
  [trackBy]="byId"
  (rowDrop)="move($event)"
>
  <durusu-column name="handle">
    <th *tableHeaderCell><span class="dub-assistive-only">Reorder</span></th>
    <td *tableCell="let step of steps()">
      <button
        durusuButton="text"
        type="button"
        tableRowDragHandle
        [attr.aria-label]="'Reorder ' + step.name"
      >
        …
      </button>
    </td>
  </durusu-column>
  …
</table>
```

```ts
move(event: RowDropEvent): void {
    // A copy: `moveItemInArray` works in place, and a signal set to the array it holds notifies nobody.
    this.steps.set(moveItemInArray([...this.steps()], event.previousIndex, event.currentIndex));
}
```

| `tableRowReorder`    | Type                      | Default | Notes                                                          |
| -------------------- | ------------------------- | ------- | -------------------------------------------------------------- |
| `rowReorderDisabled` | `boolean`                 | `false` | Stops every row, without taking the handles away.              |
| `rowReorderCanDrag`  | `(row, index) => boolean` |         | Whether a row may be picked up.                                |
| `rowReorderCanDrop`  | `(index) => boolean`      |         | Whether a row may come to rest at a position in the new order. |
| `(rowDrop)`          | `RowDropEvent`            |         | `{ previousIndex, currentIndex, source }`.                     |

Give the table a `trackBy`: without it a reorder rebuilds every row element, and the pointer loses what it was dragging.

A row with no handle cannot be dragged, which is how a heading or total row is left alone. A handle that is `disabled`, or `aria-disabled="true"`, holds its own row still.

The handle is a `<button>`, not the row: a row carrying `tabindex` breaks a screen reader's table navigation. Space or Enter picks the row up, the arrows move it one position at a time, Space or Enter puts it down, and Escape abandons the move. Each step is announced, the carried row is marked, and a `primary` line is drawn where it would land. A position `rowReorderCanDrop` refuses is stepped over.

While a sort is active, the indexes `rowDrop` reports are positions in the sorted rows, not in your data. Turn reordering off while a sort is active:

```html
[rowReorderDisabled]="sort().direction !== ''"
```

The dragged row travels as a copy in a table of its own, raised with `elevation-2`, while its slot is dimmed.

## Sticky

`stickyHeader` and `stickyFooter`, `sticky` on a declared row, and `sticky` or `stickyEnd` on a column keep those cells in view as the table's scrolling box scrolls, usually a [container](#the-container).

Once rows scroll under it, a stuck header takes `elevation-2`, and drops it again at the top. Cells are opaque, so nothing scrolling under a stuck cell shows through. The last column of a stuck run carries a rule against the columns scrolling past.

The table measures the stuck columns and rows once after its structure changes, and again when the table or a measured cell resizes, and writes logical offsets, so right to left needs nothing more. Stuck header rows stack, and `pinned` data rows stack under them. Put pinned rows first to keep them at the top; a pinned row further down sticks once it is scrolled to.

In `<durusu-table>`, a stuck header or footer row sticks as a whole; stuck columns need a native table.

## Virtual rows

`virtual` renders only the rows in view of the table's scrolling box, and `buffer` rows either side; the rows above and below are space, hidden from assistive technology. Screen readers hear every row: `aria-rowcount` counts them all, and each row has its own `aria-rowindex`.

```html
<durusu-table-container aria-label="Events" class="events">
  <table durusuTable virtual stickyHeader [data]="events" [trackBy]="byId">
    …
  </table>
</durusu-table-container>
```

Rows are taken to be of one height, measured off the rows rendered, `itemSize` until then, and a virtual table keeps each cell's text on one line. Stripes follow each row's index, so they stay on their rows as the window moves. Detail rows and `pinned` rows are not for a virtual table. A [reordered](#reordering) row moves among the rows rendered: dragging does not scroll the box.

## Resizing columns

`resizableColumns` on the table, or `resizable` on a column, puts a handle on the end edge of its header cell. Drag it, or focus it and use the arrow keys, 16px a press, 64px with Shift. Home and End go to the column's `minWidth` and `maxWidth`; Delete, Backspace or a double-click give the width back to the table.

The handle is a `role="separator"`, named "Resize Name column", its value the width, "180 pixels". The widths are `[(columnWidths)]`, by column name, in pixels: save them and give them back. `(columnResize)` says when a resize ends, to save then rather than at every move.

```html
<table
  durusuTable
  resizableColumns
  [(columnWidths)]="widths"
  (columnResize)="save()"
>
  …
</table>
```

## Choosing columns

`durusu-column-picker` is a button that opens a popover listing a table's columns. A checkbox shows or hides each, and two buttons move a shown one up or down. It writes the table's `columns`, so `[(columns)]` keeps the choice.

```html
<durusu-column-picker [for]="table" />
<table durusuTable #table="durusuTable" [(columns)]="columns">
  …
</table>
```

The shown columns are listed first, in order, then the hidden ones. A `hideable="false"` column, a select column, and the last column shown cannot be hidden. Reset gives the columns back as they were when the picker was first opened.

## Configuration

```ts
providers: [
  provideTableConfig({ dividers: 'none', striped: true }),
  provideTextColumnConfig({ headerText: (name) => name.toUpperCase() }),
  provideTableLabels({ selectRow: "Chagua safu", sort: "Panga" }),
];
```

| `TableConfig` | Default  |
| ------------- | -------- |
| `dividers`    | `'full'` |
| `striped`     | `false`  |

| `TextColumnConfig` | Default               |
| ------------------ | --------------------- |
| `headerText`       | the name, capitalised |
| `value`            | `row[name]`           |

| `TableLabels`                    | Default                                                            |
| -------------------------------- | ------------------------------------------------------------------ |
| `selectAll`, `selectRow`         | `'Select all rows'`, `'Select row'`                                |
| `selectColumn`                   | `'Select'`                                                         |
| `sort`                           | `'Sort'`                                                           |
| `columns`, `resetColumns`        | `'Columns'`, `'Reset columns'`                                     |
| `moveColumnUp`, `moveColumnDown` | `column => 'Move ' + column + ' up'`, `… down`                     |
| `resizeColumn`, `columnWidth`    | `column => 'Resize ' + column + ' column'`, `px => px + ' pixels'` |

Inputs on a table or column win over the configuration.

## Theming

```scss
@use "@durusu/ui" as durusu;

.ledger {
  @include durusu.table-overrides(
    (
      header-background-color: durusu.token(surface-subtle),
      row-height: 3rem,
      cell-padding-inline: 16px,
      font: durusu.font(body-medium),
    )
  );
}
```

The table is dense by default, 40px rows under a 36px header. For roomier rows, raise `row-height` and the cell padding, and take the cells' type up a step, as `.ledger` does.

An unknown token fails the build and lists the valid ones.

- Heights: `row-height` (body and footer rows), `header-height`
- Spacing: `cell-padding-inline`, `cell-padding-block`, `select-cell-width`, `no-data-padding`, `loading-padding`, `detail-padding-block`
- Rules: `border-width`, `border-color`
- Backgrounds: `background-color`, `header-background-color`, `footer-background-color`, `stripe-background-color`, `detail-background-color`
- States: `hover-state-layer-color`, `hover-state-layer-opacity`, `selected-state-layer-color`, `selected-state-layer-opacity`, `loading-opacity`
- Text: `text-color`, `header-text-color`, `sorted-header-text-color`, `footer-text-color`, `no-data-text-color`
- Type: `font`, `header-font` and `footer-font`
- Placeholder rows: `placeholder-height`, `placeholder-border-radius`, `placeholder-background-color`, `placeholder-pulse-duration`, `placeholder-pulse-opacity`
- Sorting: `sort-gap`, `sort-indicator-size`, `sort-indicator-color`, `sort-indicator-sorted-color`, `sort-indicator-idle-opacity`
- Sticky header: `sticky-header-elevation-shadow`
- Reordering: `drag-placeholder-opacity`, `drag-preview-elevation-shadow`, `drag-preview-background-color` (`surface`), `drop-line-width`, `drop-line-color`
- Resizing: `resize-handle-width`, `resize-line-width`, `resize-line-color`, `resize-line-active-color`
- Column picker: `column-picker-gap`, `column-picker-padding`, `column-picker-min-width`
- Container: `container-background-color`, `container-border-width`, `container-border-color`, `container-border-radius`, `container-footer-padding-block`, `container-footer-padding-inline`
- Focus and motion: `focus-ring-offset`, `focus-ring-border-radius`, `transition-duration`, `transition-easing`

Hover and the selected tint are state layers over the cell's own ground, so cells stay opaque and stuck ones cover what scrolls under them. A translucent `background-color` would show it through.

The table's modifiers (`dividers`, `striped`, `loading`) reach its own rows only, never a table nested in a cell. All styles sit in `@layer durusu.components`, so unlayered app CSS wins without `!important`.

## Accessibility

- A native table keeps its semantics; `<durusu-table>` gets `table`, `row`, `columnheader` and `cell` roles. The rows are not focusable and there is no arrow-key navigation: Tab moves between the controls in it. This is a table, not an editable grid.
- Name the table: a container's `aria-label` names its scrolling box as a region, or give the table a `<caption>`, `aria-label` or `aria-labelledby`.
- Selection is through checkboxes, each named by `rowLabel`, with select-all checked, mixed or clear; or, for one row, radios sharing a name. Selected rows are not marked `aria-selected`: the control says it.
- A paged table reads "row 6 of 23", not "row 1 of 5", from `rowCount` and `rowOffset`, which a view sets.
- `tableRowToggle` ties the button that opens a detail row to it with `aria-controls`.
- Placeholder rows are `aria-hidden`, and the table is `aria-busy` while loading.
- Sorting: a real button per sortable header, described by `sortLabel`, with `aria-sort` on the cell, `none` on a sortable column that isn't sorted.
- Reordering: a named button per row, never the row itself. Every step is announced, and the carried row and the landing line are drawn for sighted keyboard users.
- The focus ring shows for keyboard focus only.
- Forced colours: a selected row is framed in `Highlight`, the focus ring is `Highlight`, and rules, sort arrows and placeholder bars stay visible. The drop line becomes a `Highlight` border.

## Patterns

The examples page shows each one.

- **Column chooser:** a `durusu-column-picker`, or bind `columns` to a list the page changes.
- **Filter row:** a header-only column under each column, holding its input, shown by a second `durusu-header-row`; the page filters `data`.
- **Remembered view:** the sort, filters, columns and widths are the page's, so it can save them and read them back.
- **Collapsible groups and subtotals:** heading and subtotal rows from `*tableRow`, with the page leaving out a closed group's rows.
- **Footer totals:** footer cells on the columns that total, in `tabular-nums` like the figures above them.
- **Filling a panel:** make the panel a flex column and the container `flex: 1; min-block-size: 0`.
