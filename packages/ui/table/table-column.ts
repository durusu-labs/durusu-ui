import {
    Directive,
    TemplateRef,
    booleanAttribute,
    contentChild,
    inject,
    input
} from '@angular/core';
import { optionalBooleanAttribute, optionalNumberAttribute, valueOr } from '@durusu/base/utils';
import {
    CellContext,
    ColumnAlign,
    TABLE_HOST,
    outsideTableError,
    TableColumnBase
} from '@durusu/base/table';

/** Template of a column's body cells. Its element is the cell. */
@Directive({ selector: '[tableCell]' })
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export class TableCell<T = any> {
    /** @docs-private */
    readonly template = inject<TemplateRef<CellContext<T>>>(TemplateRef);

    /** Rows of the table. Only types the template. */
    readonly tableCellOf = input<readonly T[] | null | undefined>();

    /** Types `let row` in the template as the table's row type. */
    static ngTemplateContextGuard<T>(
        _directive: TableCell<T>,
        _context: unknown
    ): _context is CellContext<T> {
        return true;
    }
}

/** Template of a column's header cell: `<th *tableHeaderCell>`. */
@Directive({ selector: '[tableHeaderCell]' })
export class TableHeaderCell {
    /** @docs-private */
    readonly template = inject<TemplateRef<unknown>>(TemplateRef);
}

/** Template of a column's footer cell: `<td *tableFooterCell>`. */
@Directive({ selector: '[tableFooterCell]' })
export class TableFooterCell {
    /** @docs-private */
    readonly template = inject<TemplateRef<unknown>>(TemplateRef);
}

/** Column with templates for its header, body and footer cells. */
@Directive({
    // An element the table reads and never shows.
    // eslint-disable-next-line @angular-eslint/directive-selector
    selector: 'durusu-column',
    exportAs: 'durusuColumn'
})
export class Column<T = unknown> extends TableColumnBase<T> {
    protected readonly _errorName = 'a column';

    /** Name the column is referred to by, in the table's `columns`. */
    readonly name = input.required<string>();

    /** Alignment of the content in every cell of the column. Defaults to `'start'`. */
    readonly align = input('start', { transform: valueOr<ColumnAlign>('start') });

    /** Name of the column in a column picker and on its resize handle. Defaults to its name. */
    readonly label = input<string | undefined>(undefined);

    /** Whether a column picker may hide the column. Defaults to `true`. */
    readonly hideable = input(true, { transform: booleanAttribute });

    /** Whether the column can be resized. Defaults to the table's `resizableColumns`. */
    readonly resizable = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { transform: optionalBooleanAttribute }
    );

    /** Narrowest width of the column, resized, in pixels. Defaults to `48`. */
    readonly minWidth = input<number | undefined, number | string | null | undefined>(undefined, {
        transform: optionalNumberAttribute
    });

    /** Widest width of the column, resized, in pixels. Defaults to no limit. */
    readonly maxWidth = input<number | undefined, number | string | null | undefined>(undefined, {
        transform: optionalNumberAttribute
    });

    /** @docs-private */
    readonly cell = contentChild(TableCell<T>);
    /** @docs-private */
    readonly headerCell = contentChild(TableHeaderCell);
    /** @docs-private */
    readonly footerCell = contentChild(TableFooterCell);

    /** @docs-private */
    headerTemplate(): TemplateRef<unknown> | null {
        return this.headerCell()?.template ?? null;
    }

    /** @docs-private */
    cellTemplate(): TemplateRef<CellContext<T>> | null {
        return this.cell()?.template ?? null;
    }

    /** @docs-private */
    footerTemplate(): TemplateRef<unknown> | null {
        return this.footerCell()?.template ?? null;
    }
}

/** Template of the detail shown under an expanded row, across every column. */
@Directive({ selector: 'ng-template[tableRowDetail]' })
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export class TableRowDetail<T = any> {
    /** @docs-private */
    readonly template = inject<TemplateRef<CellContext<T>>>(TemplateRef);

    /** Rows of the table. Only types the template. */
    readonly tableRowDetailOf = input<readonly T[] | null | undefined>();

    /** Types `let-row` in the template as the table's row type. */
    static ngTemplateContextGuard<T>(
        _directive: TableRowDetail<T>,
        _context: unknown
    ): _context is CellContext<T> {
        return true;
    }
}

/** Control that opens a row's detail. Handling the click is up to you. */
@Directive({
    selector: '[tableRowToggle]',
    host: {
        '[attr.aria-expanded]': '_expanded()',
        '[attr.aria-controls]': '_controls()'
    }
})
export class TableRowToggle {
    /** Row whose detail the control opens. */
    readonly row = input.required<unknown>();

    private readonly _table = inject(TABLE_HOST, { optional: true });

    constructor() {
        if (!this._table) throw outsideTableError('a row toggle');
    }

    // Methods, not computeds, so an `expanded` function that reads plain state is followed.
    protected _expanded(): boolean {
        return this._table?.isRowExpanded(this.row()) ?? false;
    }

    protected _controls(): string | null {
        return this._table?.detailId(this.row()) ?? null;
    }
}

/** Template shown in a row while the table is `loading` without placeholder rows. */
@Directive({ selector: 'ng-template[tableLoading]' })
export class TableLoading {
    /** @docs-private */
    readonly template = inject<TemplateRef<unknown>>(TemplateRef);
}

/** Template shown in place of the rows when there are none. */
@Directive({ selector: 'ng-template[tableNoData]' })
export class TableNoData {
    /** @docs-private */
    readonly template = inject<TemplateRef<unknown>>(TemplateRef);
}
