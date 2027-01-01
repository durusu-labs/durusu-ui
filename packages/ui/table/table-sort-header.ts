import { NgTemplateOutlet } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    Directive,
    InjectionToken,
    afterRenderEffect,
    ViewEncapsulation,
    booleanAttribute,
    computed,
    effect,
    inject,
    input,
    output,
    signal,
    forwardRef
} from '@angular/core';
import { IdGenerator } from '@durusu/base/a11y';
import { optionalBooleanAttribute, valueOr } from '@durusu/base/utils';
import {
    advanceSort,
    ariaSortOf,
    TABLE_HOST,
    isSorted,
    NO_SORT,
    SortDirection,
    SortState
} from '@durusu/base/table';
import { Column } from './table-column';
import { injectTableLabels } from './table-config';
import {
    duplicateSortIdError,
    invalidSortDirectionError,
    missingSortIdError,
    sortHeaderOutsideSortError
} from './table-errors';

/** Sort header, as the sort sees it: the name it sorts by now. */
export interface SortHeaderRef {
    /** Returns the name the header sorts by. */
    id(): string;
}

/** Sort, as its headers see it. */
export interface SortHost {
    /** Returns the sort state. */
    readonly state: () => SortState;
    /** Returns the direction a newly pressed column starts at. */
    readonly start: () => SortDirection;
    /** Returns whether the cycle skips going back to unsorted. */
    readonly clearDisabled: () => boolean;
    /** Returns whether every header is turned off. */
    readonly disabled: () => boolean;
    /** Takes a header in under a name. */
    register(id: string, header: SortHeaderRef): void;
    /** Gives up a header. */
    deregister(header: SortHeaderRef): void;
    /** Asks for the sort that pressing a header gives. */
    press(
        id: string,
        options: { start?: SortDirection | undefined; clearDisabled?: boolean | undefined }
    ): void;
}

/** Injection token that provides the sort to its headers. */
export const DURUSU_TABLE_SORT = new InjectionToken<SortHost>('DURUSU_TABLE_SORT');

/** Sort state of the headers inside it. Reports changes and never reorders anything itself. */
@Directive({
    selector: '[tableSort]',
    exportAs: 'tableSort',
    host: { class: 'duc-table-sort' },
    providers: [{ provide: DURUSU_TABLE_SORT, useExisting: forwardRef(() => TableSort) }]
})
export class TableSort implements SortHost {
    /** Sort state: which column is sorted, and which way. Defaults to `NO_SORT`. */
    readonly sort = input(NO_SORT, { transform: valueOr<SortState>(NO_SORT) });

    /** Direction a column takes when first pressed. Defaults to `'asc'`. */
    readonly sortStart = input('asc', { transform: valueOr<SortDirection>('asc') });

    /** Whether the cycle skips going back to unsorted. Defaults to `false`. */
    readonly sortClearDisabled = input(false, { transform: booleanAttribute });

    /** Whether sorting is turned off for every header inside. */
    readonly sortDisabled = input(false, { transform: booleanAttribute });

    /** Emits the sort state that a pressed header asks for. */
    readonly sortChange = output<SortState>();

    /** Names of the headers, checked for duplicates once they settle. */
    private readonly _ids = signal<ReadonlyMap<SortHeaderRef, string>>(new Map());

    /** Table the sort is on, whose view holds the sort. */
    private readonly _table = inject(TABLE_HOST, { self: true, optional: true });

    constructor() {
        afterRenderEffect(() => {
            const seen = new Set<string>();
            for (const id of this._ids().values()) {
                if (seen.has(id)) throw duplicateSortIdError(id);
                seen.add(id);
            }
        });
    }

    /** Resolved sort state: the table view's, or the input's. */
    readonly state = computed<SortState>(() => {
        const state = this._table?.view?.()?.sort() ?? this.sort();
        const direction = state.direction;
        if (direction !== '' && direction !== 'asc' && direction !== 'desc') {
            throw invalidSortDirectionError(direction);
        }
        return state;
    });

    /**
     * Implemented as part of `SortHost`.
     * @docs-private
     */
    readonly start = (): SortDirection => this.sortStart();
    /**
     * Implemented as part of `SortHost`.
     * @docs-private
     */
    readonly clearDisabled = (): boolean => this.sortClearDisabled();
    /**
     * Implemented as part of `SortHost`.
     * @docs-private
     */
    readonly disabled = (): boolean => this.sortDisabled();

    /**
     * Implemented as part of `SortHost`. Duplicates are checked after render.
     * @docs-private
     */
    register(id: string, header: SortHeaderRef): void {
        if (!id) throw missingSortIdError();
        this._ids.update(ids => new Map(ids).set(header, id));
    }

    /**
     * Implemented as part of `SortHost`.
     * @docs-private
     */
    deregister(header: SortHeaderRef): void {
        this._ids.update(ids => {
            const next = new Map(ids);
            next.delete(header);
            return next;
        });
    }

    /**
     * Implemented as part of `SortHost`.
     * @docs-private
     */
    press(
        id: string,
        options: { start?: SortDirection | undefined; clearDisabled?: boolean | undefined }
    ): void {
        if (this.disabled()) return;
        const next = advanceSort(this.state(), id, {
            start: options.start ?? this.start(),
            clearDisabled: options.clearDisabled ?? this.clearDisabled()
        });
        // A view sorts its own rows. The output still emits.
        this._table?.view?.()?.sort.set(next);
        this.sortChange.emit(next);
    }
}

/** Custom icon in a sort header, in place of the arrow. */
@Directive({ selector: '[tableSortIcon]' })
export class TableSortIcon {}

/** Header cell that sorts its column through a button inside the cell. */
@Component({
    // An attribute selector, as the cell is your `th`.
    // eslint-disable-next-line @angular-eslint/component-selector
    selector: '[tableSortHeader]',
    exportAs: 'tableSortHeader',
    template: `
        <!-- Projected once, then stamped in whichever branch shows. -->
        <ng-template #content><ng-content /></ng-template>
        <ng-template #icon>
            <ng-content select="[tableSortIcon]">
                <svg class="duc-table-sort-header__arrow" viewBox="0 0 16 16" focusable="false">
                    <path d="M8 13V3.5M3.75 7.5 8 3.25l4.25 4.25" />
                </svg>
            </ng-content>
        </ng-template>
        <ng-template #indicator>
            <span
                class="duc-table-sort-header__indicator"
                [class.duc-table-sort-header__indicator--descending]="_direction() === 'desc'"
                aria-hidden="true"
            >
                <ng-container [ngTemplateOutlet]="icon" />
            </span>
        </ng-template>

        @if (_disabled()) {
            <span class="duc-table-sort-header__label">
                <span class="duc-table-sort-header__content"
                    ><ng-container [ngTemplateOutlet]="content"
                /></span>
                @if (_sorted()) {
                    <ng-container [ngTemplateOutlet]="indicator" />
                }
            </span>
        } @else {
            <button
                type="button"
                class="duc-table-sort-header__button"
                [attr.aria-describedby]="_descriptionId"
                (click)="_press()"
            >
                <span class="duc-table-sort-header__content"
                    ><ng-container [ngTemplateOutlet]="content"
                /></span>
                <ng-container [ngTemplateOutlet]="indicator" />
            </button>
            <span class="duc-table-sort-header__description" [id]="_descriptionId" hidden>{{
                _sortLabel()
            }}</span>
        }
    `,
    imports: [NgTemplateOutlet],
    host: {
        class: 'duc-table-sort-header',
        '[class.duc-table-sort-header--disabled]': '_disabled()',
        '[class.duc-table-sort-header--sorted]': '_sorted()',
        '[attr.aria-sort]': '_ariaSort()'
    },
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class TableSortHeader {
    private readonly _labels = injectTableLabels();
    private readonly _sort = inject(DURUSU_TABLE_SORT, { optional: true });
    private readonly _column = inject(Column, { optional: true });

    /** Name to sort by. Defaults to the name of the column the cell belongs to. */
    readonly tableSortHeader = input('', { transform: valueOr('') });

    /** Direction the first press gives, for this column alone. Defaults to the sort's. */
    readonly start = input<SortDirection | undefined>(undefined);

    /** Whether this column alone skips going back to unsorted. Defaults to the sort's. */
    readonly clearDisabled = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { transform: optionalBooleanAttribute }
    );

    /** Whether sorting is turned off for this column. */
    readonly disabled = input(false, { transform: booleanAttribute });

    /** Accessible description of the button. Defaults to the labels'. */
    readonly sortLabel = input<string | undefined>(undefined);

    /** @docs-private */
    protected readonly _descriptionId = inject(IdGenerator).nextId('duc-table-sort-description');

    /** Name the header sorts by. */
    readonly id = computed(() => this.tableSortHeader() || (this._column?.name() ?? ''));

    protected readonly _sortLabel = computed(() => this.sortLabel() ?? this._labels.sort);

    constructor() {
        const sort = this._sort;
        if (!sort) throw sortHeaderOutsideSortError();
        // Registers again under each new name.
        effect(onCleanup => {
            const id = this.id();
            sort.register(id, this);
            onCleanup(() => sort.deregister(this));
        });
    }

    protected _disabled(): boolean {
        return this.disabled() || (this._sort?.disabled() ?? false);
    }

    protected _sorted(): boolean {
        return this._sort ? isSorted(this._sort.state(), this.id()) : false;
    }

    protected _direction(): SortDirection {
        return this._sorted() ? (this._sort?.state().direction ?? '') : '';
    }

    /** Value of `aria-sort`: `none` on a sortable column, so it announces it can be sorted. */
    protected _ariaSort(): string | null {
        if (this._disabled() && !this._sorted()) return null;
        return this._sort ? ariaSortOf(this._sort.state(), this.id()) : null;
    }

    protected _press(): void {
        if (this._disabled()) return;
        this._sort?.press(this.id(), {
            start: this.start(),
            clearDisabled: this.clearDisabled()
        });
    }
}
