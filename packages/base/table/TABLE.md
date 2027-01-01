# Durusu Base — Table

`@durusu/base/table` is the engine under a table, with no look of its own. It keeps the columns and row definitions a table declares, works out what renders, positions the rows for assistive technology, sticks rows and columns, renders only the rows in view when asked, and resizes columns. It owns no selector, no template and no styles: a table extends it, names its block and renders the rows.

`@durusu/ui/table` is the styled table over it.

```ts
import {
  TABLE_HOST,
  TableBase,
  TableColumnBase,
  tableView,
} from "@durusu/base/table";
```

| Piece                 | What it is                                                              |
| --------------------- | ----------------------------------------------------------------------- |
| `TableBase`           | The table: inputs, the row and column model, sticking, virtual rows.    |
| `TableColumnBase`     | A column: joins its table, `sticky` and `stickyEnd`.                    |
| `TableSectionRowBase` | A header or footer row definition, with `columns` and `sticky`.         |
| `TableBodyRowBase`    | A body row definition, picked by a predicate.                           |
| `TableView`           | Rows filtered, sorted and paged in the client, with a selection.        |
| Sort state            | `SortState`, `NO_SORT`, `advanceSort`, `nextDirection`, `ariaSortOf`, … |
| `TABLE_HOST`          | Injection token by which columns, rows and slots find their table.      |

## A table

A table is a component that extends `TableBase`, provides itself as `TABLE_HOST` and supplies:

| Member                           | Notes                                                                    |
| -------------------------------- | ------------------------------------------------------------------------ |
| `_block`                         | Block name of every class the base writes, such as `my-grid`.            |
| `rowCount`                       | Signal of the total number of body rows, or `undefined`. Often an input. |
| `_noData`, `_detail`, `_loading` | Signals of the optional templates, each an object with a `template`.     |
| `_resizeLabel(column)`           | Accessible name of a column's resize handle.                             |
| `_widthText(pixels)`             | Value text of a resize handle.                                           |

```ts
@Component({
  selector: "my-grid",
  imports: [NgTemplateOutlet],
  templateUrl: "./grid.html",
  host: { class: "my-grid" },
  providers: [{ provide: TABLE_HOST, useExisting: forwardRef(() => Grid) }],
})
export class Grid<T> extends TableBase<T> {
  protected readonly _block = "my-grid";
  readonly rowCount = input<number>();
  protected readonly _noData = contentChild(GridNoData);
  protected readonly _detail = contentChild(GridRowDetail<T>);
  protected readonly _loading = contentChild(GridLoading);

  protected _resizeLabel(column: string): string {
    return `Resize ${column} column`;
  }

  protected _widthText(pixels: number): string {
    return `${pixels} pixels`;
  }
}
```

The base sets the host's `role` (the static one given, or `table`), `aria-rowcount` and `aria-busy`.

### The template

The table's template renders the rows from what the base works out. Each row is an element with the classes the base returns, and each cell is the root element of a column's template.

| Member                                          | Use                                                                    |
| ----------------------------------------------- | ---------------------------------------------------------------------- |
| `_native`                                       | Whether the host is a `<table>`, so rows are `tr` and cells `th`/`td`. |
| `_shown()`                                      | Columns shown, in order.                                               |
| `_hasHeader()`, `_headerRows()`                 | Header rows, each with its `columns`. Likewise for the footer.         |
| `_sectionRowClasses(row, section)`              | Classes of a header or footer row.                                     |
| `_bodyViews()`                                  | Data rows to render: `context`, `template` and `columns` of each.      |
| `_bodyRowClasses(view)`                         | Classes of a body row, `rowClass` included.                            |
| `_trackBy()`                                    | Tracking function for the rows.                                        |
| `_detailOf(view)`, `_detailIdAt(index)`         | Detail template of an expanded row, and the detail row's ID.           |
| `_ariaRowIndex(section, index)`                 | A row's position among all the rows, or `null` when unknown.           |
| `_placeholders()`                               | Keys of the placeholder rows shown while loading.                      |
| `_showLoading()`, `_showNoData()`               | Whether to render the loading or the empty row.                        |
| `_virtual()`, `_spaceBefore()`, `_spaceAfter()` | Virtual rows: heights of the two spacer rows.                          |

```html
@for (view of _bodyViews(); track _trackBy()(view.context.$implicit, $index)) {
  <div
    [class]="_bodyRowClasses(view)"
    role="row"
    [attr.aria-rowindex]="_ariaRowIndex('body', view.context.index)"
  >
    @for (column of view.columns; track column.name()) {
      <ng-container
        [ngTemplateOutlet]="column.cellTemplate()"
        [ngTemplateOutletContext]="view.context"
      />
    }
  </div>
}
```

A row whose `view.template` is set renders that template in place of its columns' cells. A virtual table renders an element with `<block>__spacer <block>__spacer--before` above the rows and one with `--after` below them, at the heights the base gives.

### Classes

After each render the base marks the cells it finds in the rows, and leaves classes it did not write alone. With `_block = 'my-grid'`:

| Class                                                   | On                                          |
| ------------------------------------------------------- | ------------------------------------------- |
| `my-grid__row`, `--header`, `--body`, `--footer`        | Rows, by section.                           |
| `my-grid__row--alternate`, `--templated`, `--selected`  | Body rows.                                  |
| `my-grid__row--sticky`, `--pinned`                      | Stuck rows. Pinned ones are body rows.      |
| `my-grid__cell`, `--header`, `--footer`                 | Cells.                                      |
| `my-grid__cell--column-<name>`                          | Every cell of a column. See `_columnClass`. |
| `my-grid__cell--align-start`, `-center`, `-end`         | Cells, by their column's `align`.           |
| `my-grid__cell--sticky`, `--sticky-end`                 | Cells of stuck columns.                     |
| `my-grid__cell--sticky-edge-start`, `--sticky-edge-end` | The cell at the boundary of each stuck run. |
| `my-grid__cell--resizable`, `my-grid__resize-handle`    | A resizable header cell, and its separator. |

Override `_columnClass(column)` to name the column class differently.

The rows marked `placeholder`, `detail`, `loading` and `no-data` are the template's own.

### Sticking

The base measures and writes offsets; the table's styles do the sticking.

- A stuck cell gets `inset-inline-start` or `inset-inline-end` inline, the width of the stuck columns before it. Style `__cell--sticky` and `__cell--sticky-end` with `position: sticky`.
- A stuck row gets `--dub-table-sticky-offset`, the height of the stuck rows before it. Style `__row--sticky` with `position: sticky` and `inset-block-start` or `inset-block-end` set to it.
- `_headerStuck()` is true while rows are scrolled under a stuck header.

### Inputs and outputs

`data`, `view`, `columns`, `trackBy`, `rowClass`, `fixedLayout`, `loading`, `placeholderRows`, `expanded`, `pinned`, `rowOffset`, `stickyHeader`, `stickyFooter`, `virtual`, `itemSize`, `buffer`, `scrollContainer`, `resizableColumns` and `columnWidths`, with the outputs `rendered` and `columnResize`. They are documented on the styled table, which adds only its look.

## A column

A column extends `TableColumnBase`, which finds the table by injection and joins it once the name is set. A column declared outside a table throws.

| Member             | Notes                                                           |
| ------------------ | --------------------------------------------------------------- |
| `name`             | Signal of the name the column is referred to by.                |
| `align`            | Signal of `'start'`, `'center'` or `'end'`.                     |
| `_errorName`       | What the column is called in errors, such as `'a text column'`. |
| `headerTemplate()` | Template of the header cell, or `null` for an empty cell.       |
| `cellTemplate()`   | Template of the body cells, with a `CellContext` of the row.    |
| `footerTemplate()` | Template of the footer cell, or `null`.                         |

The root element of each template is the cell. Optional members of `TableColumn` add more:
`label()`, `hideable()`, `resizable()`, `minWidth()`, `maxWidth()` and `isRowSelected(row)`.

```ts
@Directive({ selector: "my-grid-column" })
export class GridColumn<T> extends TableColumnBase<T> {
  protected readonly _errorName = "a grid column";
  readonly name = input.required<string>();
  readonly align = input<ColumnAlign>("start");
  private readonly _cell = contentChild(GridCell<T>);

  cellTemplate() {
    return this._cell()?.template ?? null;
  }
  headerTemplate() {
    return null;
  }
  footerTemplate() {
    return null;
  }
}
```

## Rows

`TableSectionRowBase` is a header or footer row with its own `columns` and `sticky`; a subclass sets `section`. Declared header rows replace the default one. `TableBodyRowBase` is a body row definition; a subclass supplies `predicate` and `columns`, and may carry a `template` for rows that render their own cells. The first definition whose predicate matches a row wins, and one without a predicate is the fallback.

## A view

`tableView(options)` returns a `TableView`: rows filtered, sorted and paged in the browser, with a selection. Given to a table as `view`, it wins over `data`, and the table counts every row for assistive technology.

```ts
readonly view = tableView({ data: this.products, pageSize: 10 });
```

| Option      | Default          | What it is                                                                            |
| ----------- | ---------------- | ------------------------------------------------------------------------------------- |
| `data`      | required         | All the rows: a signal, or a function that reads signals.                             |
| `sort`      | none             | The sort to start with.                                                               |
| `sortBy`    | `row[name]`      | Functions that read a column's value for sorting, by column name.                     |
| `compare`   | a natural order  | Compares two values. By default the order follows the locale, with empty values last. |
| `filter`    | `''`             | The text filter to start with.                                                        |
| `filterBy`  | every text value | The columns the text filter searches, or a function that decides.                     |
| `where`     | `null`           | A function that picks the rows to keep, beyond the text.                              |
| `pageSize`  | `0`              | Rows on a page, or `0` for one page of every row.                                     |
| `selection` | `'multiple'`     | A `SelectionModel`, or the mode of a new one, `'single'` or `'multiple'`.             |
| `selectAll` | `'page'`         | What select-all covers: the page, or every row the filters keep.                      |

| Member                              | What it is                                                                                                  |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `sort`, `filter`, `where`           | Writable signals of the sort, the text filter and the row filter. The text filter ignores case and accents. |
| `pageSize`, `pageIndex`             | Writable signals. The page index goes back to 0 when the sort, a filter or the page size changes.           |
| `all`, `filtered`, `sorted`         | Signals of every row, the rows the filters keep, and those rows sorted.                                     |
| `rows`                              | Signal of the rows on the page.                                                                             |
| `total`, `pageCount`                | Signals of the number of rows kept, and of pages, at least one.                                             |
| `page`, `offset`                    | Signals of the page shown, held to the last page, and of its first row's index among the rows kept.         |
| `selection`                         | The `SelectionModel` the select column reads and drives.                                                    |
| `selectAllRows`                     | Signal of the rows select-all covers.                                                                       |
| `setPage({ pageIndex, pageSize? })` | Applies a paginator's event.                                                                                |
| `clearFilters()`                    | Clears the text filter and the row filter, and returns to the first page.                                   |

A page size below 1, or one that is not a number, means one page. A fraction is rounded down.

## Sort state

Sort state is a plain `SortState` of `active` and `direction`. `advanceSort(state, id, options)` returns the state after a header is pressed, `nextDirection` steps one direction, and `ariaSortOf(state, id)` gives a header its `aria-sort`. Nothing here reorders rows: a view does, or you do.
