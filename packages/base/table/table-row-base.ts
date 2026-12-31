import {
    DestroyRef,
    Directive,
    OnInit,
    Signal,
    booleanAttribute,
    inject,
    input,
    signal
} from '@angular/core';
import { TABLE_HOST, joinTableRow, TableRowDef } from './table-types';

// The row definitions of a table, as abstract directives with no selector.

/** Base of the header and footer row definitions. */
@Directive()
export abstract class TableSectionRowBase implements TableRowDef, OnInit {
    /** @docs-private */
    abstract readonly section: 'header' | 'footer';

    /** Names of the columns the row shows. Defaults to the table's `columns`. */
    readonly columns = input<readonly string[] | undefined>(undefined);

    /** Whether the row sticks to its edge as the table scrolls. */
    readonly sticky = input(false, { transform: booleanAttribute });

    /**
     * Section rows match every row.
     * @docs-private
     */
    readonly predicate = signal(undefined).asReadonly();

    private readonly _table = inject(TABLE_HOST, { optional: true });
    private readonly _destroyRef = inject(DestroyRef);

    ngOnInit(): void {
        joinTableRow(
            this._table,
            this as TableRowDef<never>,
            `a ${this.section} row`,
            this._destroyRef
        );
    }
}

/** Base of the body row definitions. */
@Directive()
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export abstract class TableBodyRowBase<T = any> implements TableRowDef<T>, OnInit {
    /** @docs-private */
    readonly section = 'body' as const;

    /** Function that picks the rows this definition is for, or `undefined` for the rest. */
    abstract readonly predicate: Signal<((index: number, row: T) => boolean) | undefined>;

    /** Names of the columns the rows show, or `undefined` for the table's. */
    abstract readonly columns: Signal<readonly string[] | undefined>;

    /**
     * Body rows never stick by their definition.
     * @docs-private
     */
    readonly sticky = signal(false).asReadonly();

    private readonly _table = inject(TABLE_HOST, { optional: true });
    private readonly _destroyRef = inject(DestroyRef);

    ngOnInit(): void {
        joinTableRow(this._table, this as TableRowDef<never>, 'a row', this._destroyRef);
    }
}
