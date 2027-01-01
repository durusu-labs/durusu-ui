import { NgTemplateOutlet } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    ViewEncapsulation,
    booleanAttribute,
    contentChild,
    forwardRef,
    input
} from '@angular/core';
import { TABLE_HOST, TableBase, TableColumn } from '@durusu/base/table';
import { optionalNumberAttribute, valueOr } from '@durusu/base/utils';
import { TableLoading, TableNoData, TableRowDetail } from './table-column';
import { injectTableConfig, injectTableLabels } from './table-config';
import { TableDividers } from './table-types';

/** Table of rows under column headers, native or built from `div`s with table roles. */
@Component({
    selector: 'table[durusuTable], durusu-table',
    exportAs: 'durusuTable',
    imports: [NgTemplateOutlet],
    templateUrl: './table.html',
    host: {
        class: 'duc-table',
        '[class.duc-table--dividers-full]': 'dividers() === "full"',
        '[class.duc-table--striped]': 'striped()',
        '[class.duc-table--loading]': 'loading()',
        '[class.duc-table--fixed-layout]': 'fixedLayout()',
        '[class.duc-table--virtual]': '_virtual()',
        '[class.duc-table--resizing]': '_resizing() !== null',
        '[class.duc-table--header-stuck]': '_headerStuck()'
    },
    styleUrl: './table.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    providers: [{ provide: TABLE_HOST, useExisting: forwardRef(() => Table) }]
})
export class Table<T> extends TableBase<T> {
    private readonly _labels = injectTableLabels();
    private readonly _config = injectTableConfig();

    protected readonly _block = 'duc-table';

    /** Dividers between the body rows. Defaults to the config's. */
    readonly dividers = input(this._config.dividers, {
        transform: valueOr<TableDividers>(this._config.dividers)
    });

    /** Whether every other body row is shaded. Defaults to the config's. */
    readonly striped = input(this._config.striped, { transform: booleanAttribute });

    /** Total number of body rows, when the table shows some of them. */
    readonly rowCount = input<number | undefined, number | string | null | undefined>(undefined, {
        transform: optionalNumberAttribute
    });

    protected readonly _noData = contentChild(TableNoData);
    protected readonly _detail = contentChild(TableRowDetail<T>);
    protected readonly _loading = contentChild(TableLoading);

    protected _resizeLabel(column: string): string {
        return this._labels.resizeColumn(column);
    }

    protected _widthText(pixels: number): string {
        return this._labels.columnWidth(pixels);
    }

    protected override _columnClass(column: TableColumn<T>): string {
        return `duc-column-${column.cssName()}`;
    }
}
