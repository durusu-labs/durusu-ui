import { Directive, TemplateRef, computed, inject, input, signal } from '@angular/core';
import {
    CellContext,
    TableBodyRowBase,
    TableRowDef,
    TableSectionRowBase
} from '@durusu/base/table';

/** Header row definition. Declared header rows replace the default one. */
// An element, which the table reads and never shows.
// eslint-disable-next-line @angular-eslint/directive-selector
@Directive({ selector: 'durusu-header-row' })
export class HeaderRow extends TableSectionRowBase implements TableRowDef {
    /** @docs-private */
    readonly section = 'header' as const;
}

/** Footer row definition. */
// An element, which the table reads and never shows.
// eslint-disable-next-line @angular-eslint/directive-selector
@Directive({ selector: 'durusu-footer-row' })
export class FooterRow extends TableSectionRowBase implements TableRowDef {
    /** @docs-private */
    readonly section = 'footer' as const;
}

/** Body row definition with its own column list. The first whose `when` matches wins. */
// An element, which the table reads and never shows.
// eslint-disable-next-line @angular-eslint/directive-selector
@Directive({ selector: 'durusu-row' })
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export class Row<T = any> extends TableBodyRowBase<T> {
    /** Names of the columns the rows show. Defaults to the table's `columns`. */
    readonly columns = input<readonly string[] | undefined>(undefined);

    /** Function that picks the rows this definition is for. */
    readonly when = input<((index: number, row: T) => boolean) | undefined>(undefined);

    /** @docs-private */
    readonly predicate = computed(() => this.when());
}

/** Body row definition with cells of its own, such as a group heading or a subtotal. */
@Directive({ selector: '[tableRow]' })
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export class TableRow<T = any> extends TableBodyRowBase<T> {
    /** @docs-private */
    readonly template = inject<TemplateRef<CellContext<T>>>(TemplateRef);

    /** Function that picks the rows this template is for. */
    readonly when = input<((index: number, row: T) => boolean) | undefined>(undefined, {
        alias: 'tableRowWhen'
    });

    /** Rows of the table. It is never read: it gives the compiler the row type. */
    readonly tableRowOf = input<readonly T[] | null | undefined>();

    /**
     * Templated rows render their own cells.
     * @docs-private
     */
    readonly columns = signal<readonly string[] | undefined>(undefined).asReadonly();

    /** @docs-private */
    readonly predicate = computed(() => this.when());

    /** Types `let row` in the template as the table's row type. */
    static ngTemplateContextGuard<T>(
        _directive: TableRow<T>,
        _context: unknown
    ): _context is CellContext<T> {
        return true;
    }
}
