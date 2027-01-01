import {
    ChangeDetectionStrategy,
    Component,
    TemplateRef,
    ViewEncapsulation,
    booleanAttribute,
    computed,
    input,
    viewChild
} from '@angular/core';
import { optionalBooleanAttribute, optionalNumberAttribute, valueOr } from '@durusu/base/utils';
import { CellContext, ColumnAlign, TableColumnBase } from '@durusu/base/table';
import { injectTextColumnConfig } from './table-config';

/** Column of plain text, one value per cell. */
@Component({
    selector: 'durusu-text-column',
    exportAs: 'durusuTextColumn',
    template: `
        <ng-template #header>
            @if (_native) {
                <th>{{ _headerText() }}</th>
            } @else {
                <div>{{ _headerText() }}</div>
            }
        </ng-template>
        <ng-template #cell let-row>
            @if (_native) {
                <td>{{ _value(row) }}</td>
            } @else {
                <div>{{ _value(row) }}</div>
            }
        </ng-template>
    `,
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class TextColumn<T = unknown> extends TableColumnBase<T> {
    protected readonly _errorName = 'a text column';

    private readonly _config = injectTextColumnConfig();

    /** Name of the column, and the property its cells read by default. */
    readonly name = input.required<string>();

    /** Text of the header cell. Defaults to the config's. */
    readonly headerText = input<string>();

    /** Function that reads a cell's value from a row. Defaults to the config's. */
    readonly value = input<(row: T, name: string) => unknown>();

    /** Place of the text in its cells, header included. Defaults to `'start'`. */
    readonly align = input('start', { transform: valueOr<ColumnAlign>('start') });

    /** Name of the column in a column picker and on its resize handle. Defaults to the header. */
    // Aliased, as `label()` is the column contract and falls back to the header text.
    // eslint-disable-next-line @angular-eslint/no-input-rename
    readonly labelInput = input<string | undefined>(undefined, { alias: 'label' });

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

    private readonly _header = viewChild.required<TemplateRef<unknown>>('header');
    private readonly _cell = viewChild.required<TemplateRef<CellContext<T>>>('cell');
    /** Text of the header cell. */
    protected readonly _headerText = computed(
        () => this.headerText() ?? this._config.headerText(this.name())
    );

    /** @docs-private */
    headerTemplate(): TemplateRef<unknown> | null {
        return this._header();
    }

    /** @docs-private */
    cellTemplate(): TemplateRef<CellContext<T>> | null {
        return this._cell();
    }

    /** @docs-private */
    footerTemplate(): TemplateRef<unknown> | null {
        return null;
    }

    /** @docs-private */
    label(): string | undefined {
        return this.labelInput() ?? this._headerText();
    }

    /** Reads a cell's value from its row. */
    protected _value(row: T): unknown {
        const read = this.value() ?? this._config.value;
        return read(row, this.name());
    }
}
