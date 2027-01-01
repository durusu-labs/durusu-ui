import {
    DestroyRef,
    Directive,
    OnInit,
    Signal,
    TemplateRef,
    booleanAttribute,
    inject,
    input
} from '@angular/core';
import {
    CellContext,
    ColumnAlign,
    columnCssName,
    TABLE_HOST,
    joinTable,
    TableColumn
} from './table-types';

/**
 * Base of a table's columns, as an abstract directive with no selector.
 * It joins the table it is declared in and carries what every column shares;
 * a column adds its name and its templates.
 */
@Directive()
export abstract class TableColumnBase<T = unknown> implements TableColumn<T>, OnInit {
    /** Name the column is referred to by, in the table's `columns`. */
    abstract readonly name: Signal<string>;

    /** Place of the content in every cell of the column. */
    abstract readonly align: Signal<ColumnAlign>;

    /** What the column is called in the error for one declared outside a table. */
    protected abstract readonly _errorName: string;

    /** Whether the column sticks to the start edge as the table scrolls sideways. */
    readonly sticky = input(false, { transform: booleanAttribute });

    /** Whether the column sticks to the end edge. */
    readonly stickyEnd = input(false, { transform: booleanAttribute });

    // Found by injection, so a column inside a custom component joins the same way.
    /** Table the column is declared in. */
    protected readonly _table = inject(TABLE_HOST, { optional: true });
    private readonly _destroyRef = inject(DestroyRef);

    /** Whether the table is a native `<table>`, so the cells are `th` and `td`. */
    protected readonly _native = this._table?.isNative() ?? true;

    // On init, once `name` is set.
    ngOnInit(): void {
        joinTable(this._table, this as TableColumn<never>, this._errorName, this._destroyRef);
    }

    /** Returns the template of the header cell, or `null` for an empty cell. */
    abstract headerTemplate(): TemplateRef<unknown> | null;

    /** Returns the template of the body cells, or `null` for empty cells. */
    abstract cellTemplate(): TemplateRef<CellContext<T>> | null;

    /** Returns the template of the footer cell, or `null` for an empty cell. */
    abstract footerTemplate(): TemplateRef<unknown> | null;

    /** @docs-private */
    cssName(): string {
        return columnCssName(this.name());
    }
}
