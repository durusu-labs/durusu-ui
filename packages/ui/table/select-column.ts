import { NgTemplateOutlet } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    TemplateRef,
    ViewEncapsulation,
    booleanAttribute,
    computed,
    inject,
    input,
    signal,
    viewChild
} from '@angular/core';
import { _A11yStylesLoader, IdGenerator } from '@durusu/base/a11y';
import { SelectionModel } from '@durusu/base/collections';
import { StylesRegistry, valueOr } from '@durusu/base/utils';
import { CellContext, ColumnAlign, TableColumnBase } from '@durusu/base/table';
import { Checkbox } from '@durusu/ui/checkbox';
import { RadioButton } from '@durusu/ui/radio';
import { injectTableLabels } from './table-config';
import { missingSelectionError } from './table-errors';

/** Name of a row's checkbox or radio: one text, or a function of the row. */
export type SelectRowLabel<T> = string | ((row: T, index: number) => string);

/** Column of checkboxes, or radios, that select a table's rows. */
@Component({
    selector: 'durusu-select-column',
    exportAs: 'durusuSelectColumn',
    imports: [Checkbox, RadioButton, NgTemplateOutlet],
    template: `
        <ng-template #header>
            @if (_native) {
                <th class="duc-table__cell--select">
                    <ng-container [ngTemplateOutlet]="selectAllBox" />
                </th>
            } @else {
                <div class="duc-table__cell--select">
                    <ng-container [ngTemplateOutlet]="selectAllBox" />
                </div>
            }
        </ng-template>

        <ng-template #cell let-row let-index="index">
            @if (_native) {
                <td class="duc-table__cell--select">
                    <ng-container
                        [ngTemplateOutlet]="box"
                        [ngTemplateOutletContext]="{ $implicit: row, index }"
                    />
                </td>
            } @else {
                <div class="duc-table__cell--select">
                    <ng-container
                        [ngTemplateOutlet]="box"
                        [ngTemplateOutletContext]="{ $implicit: row, index }"
                    />
                </div>
            }
        </ng-template>

        <ng-template #selectAllBox>
            @if (showSelectAll() && !_single()) {
                <durusu-checkbox
                    class="duc-table__select-all"
                    [aria-label]="_selectAllLabel()"
                    [checked]="_all()"
                    [indeterminate]="_some()"
                    [disabled]="_rows().length === 0"
                    (change)="_toggleAll()"
                />
            } @else {
                <!-- Keeps the header named without its control. -->
                <span class="dub-assistive-only">{{ label() }}</span>
            }
        </ng-template>

        <ng-template #box let-row let-index="index">
            @if (_single()) {
                <!-- Radios share a name, so the arrow keys move the choice. -->
                <durusu-radio-button
                    class="duc-table__select"
                    [name]="_groupName"
                    [aria-label]="_rowLabel(row, index)"
                    [checked]="_isSelected(row)"
                    (change)="_choose(row)"
                />
            } @else {
                <durusu-checkbox
                    class="duc-table__select"
                    [aria-label]="_rowLabel(row, index)"
                    [checked]="_isSelected(row)"
                    (change)="_toggle(row)"
                />
            }
        </ng-template>
    `,
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class SelectColumn<T = unknown> extends TableColumnBase<T> {
    protected readonly _errorName = 'a select column';

    private readonly _labels = injectTableLabels();
    private readonly _header = viewChild.required<TemplateRef<unknown>>('header');
    private readonly _cell = viewChild.required<TemplateRef<CellContext<T>>>('cell');

    /** Name the column is referred to by, in the table's `columns`. Defaults to `'select'`. */
    readonly name = input('select', { transform: valueOr('select') });

    /** Selection to read and drive. Defaults to the table view's. */
    // Aliased, as `selection` is the resolved one.
    readonly selectionInput = input<SelectionModel<T> | undefined>(undefined, {
        // eslint-disable-next-line @angular-eslint/no-input-rename
        alias: 'selection'
    });

    /** Rows that select-all covers. Defaults to the table's. */
    readonly rows = input<readonly T[] | undefined>(undefined);

    /** Whether the header shows the select-all checkbox. Defaults to `true`. */
    readonly showSelectAll = input(true, { transform: booleanAttribute });

    /**
     * Alignment of the controls.
     * @docs-private
     */
    readonly align = signal<ColumnAlign>('center').asReadonly();

    /** Accessible name of the select-all checkbox. Defaults to the labels'. */
    readonly selectAllLabel = input<string | undefined>(undefined);

    /** Accessible name of the column, without select-all. Defaults to the labels'. */
    readonly columnLabel = input<string | undefined>(undefined);

    /** Accessible name of each row's checkbox or radio. Defaults to the labels'. */
    readonly rowLabel = input<SelectRowLabel<T> | undefined>(undefined);

    /** Resolved selection. */
    readonly selection = computed<SelectionModel<T>>(() => {
        const selection =
            this.selectionInput() ??
            (this._table?.view?.()?.selection as SelectionModel<T> | undefined);
        if (!selection) throw missingSelectionError();
        return selection;
    });

    /** Whether the selection holds one row, which uses radios. */
    protected readonly _single = computed(() => !this.selection().isMultipleSelection());

    /** Name the radios share. */
    protected readonly _groupName = inject(IdGenerator).nextId('duc-table-select');

    /** Rows that select-all covers. */
    protected readonly _rows = computed<readonly T[]>(
        () =>
            this.rows() ??
            ((this._table?.selectAllRows?.() ?? this._table?.rows() ?? []) as readonly T[])
    );

    protected readonly _all = computed(() => this.selection().allSelected(this._rows()));
    protected readonly _some = computed(() => this.selection().someSelected(this._rows()));
    protected readonly _selectAllLabel = computed(
        () => this.selectAllLabel() ?? this._labels.selectAll
    );

    constructor() {
        super();
        // Loads the styles for `.dub-assistive-only`.
        inject(StylesRegistry).register(_A11yStylesLoader);
    }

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
    label(): string {
        return this.columnLabel() ?? this._labels.selectColumn;
    }

    /**
     * A column picker can't hide it.
     * @docs-private
     */
    hideable(): boolean {
        return false;
    }

    /**
     * It is never resized.
     * @docs-private
     */
    resizable(): boolean {
        return false;
    }

    /** @docs-private */
    isRowSelected(row: T): boolean {
        return this.selection().isSelected(row);
    }

    protected _isSelected(row: T): boolean {
        return this.selection().isSelected(row);
    }

    protected _rowLabel(row: T, index: number): string {
        const label = this.rowLabel() ?? this._labels.selectRow;
        return typeof label === 'function' ? label(row, index) : label;
    }

    protected _toggle(row: T): void {
        this.selection().toggle(row);
    }

    protected _choose(row: T): void {
        this.selection().select(row);
    }

    protected _toggleAll(): void {
        this.selection().toggleAll(this._rows());
    }
}
