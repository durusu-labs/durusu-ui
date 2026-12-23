import { computed, linkedSignal, Signal, signal, WritableSignal } from '@angular/core';
import { SelectionModel } from '@durusu/base/collections';
import { NO_SORT, SortState } from './table-sort';
import { clamp } from '@durusu/base/utils';

/** Function that reads a value off a row, to sort or search by. */
export type TableAccessor<T> = (row: T) => unknown;

/** Function that says which rows a view keeps, beyond its text filter. */
export type TableRowFilter<T> = (row: T) => boolean;

/** Options of a {@link TableView}. */
export interface TableViewOptions<T> {
    /** All the rows: a signal, or a function that reads signals. */
    readonly data: () => readonly T[] | null | undefined;

    /** Initial sort. Defaults to none. */
    readonly sort?: SortState;

    /** Accessors that read a column's value for sorting. Defaults to `row[name]`. */
    readonly sortBy?: Readonly<Record<string, TableAccessor<T>>>;

    /** Compares two values. Defaults to a natural, locale-aware order, empty values last. */
    readonly compare?: (first: unknown, second: unknown) => number;

    /** Initial text filter. */
    readonly filter?: string;

    /** Columns the text filter searches, or a function. Defaults to every text-like value. */
    readonly filterBy?: readonly string[] | ((row: T, text: string) => boolean);

    /** Function that picks the rows to keep beyond the text, or `null` for all. */
    readonly where?: TableRowFilter<T> | null;

    /** Rows per page, or `0` for one page. Defaults to `0`. */
    readonly pageSize?: number;

    /** Selection model, or the mode of a new one. Defaults to `'multiple'`. */
    readonly selection?: SelectionModel<T> | 'single' | 'multiple';

    /** What select-all covers: the page, or every filtered row. Defaults to `'page'`. */
    readonly selectAll?: 'page' | 'filtered';
}

/** Normalizes text for comparison, ignoring case and accents. */
function fold(text: string): string {
    return text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();
}

const COLLATOR = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Whether a value is empty, which sorts last. */
function isEmpty(value: unknown): boolean {
    if (value instanceof Date) return Number.isNaN(value.getTime());
    return value === null || value === undefined || value === '' || Number.isNaN(value);
}

/** Orders two values that `<` and `>` compare. Never `NaN`, as a subtraction of infinities is. */
function order<V extends number | bigint>(first: V, second: V): number {
    return first < second ? -1 : first > second ? 1 : 0;
}

/** Default comparison of two values, in a natural, locale-aware order. */
export function compareTableValues(first: unknown, second: unknown): number {
    if (typeof first === 'number' && typeof second === 'number') return order(first, second);
    if (typeof first === 'bigint' && typeof second === 'bigint') return order(first, second);
    if (first instanceof Date && second instanceof Date) {
        return order(first.getTime(), second.getTime());
    }
    if (typeof first === 'boolean' && typeof second === 'boolean') {
        return Number(first) - Number(second);
    }
    return COLLATOR.compare(String(first), String(second));
}

/** Values of a row the default filter searches. */
function searchable(row: unknown): unknown[] {
    if (row === null || typeof row !== 'object') return [row];
    return Object.values(row as Record<string, unknown>).filter(
        value => typeof value === 'string' || typeof value === 'number' || value instanceof Date
    );
}

/** Rows a table shows: filtered, sorted and paged in the client, with a selection. */
export class TableView<T> {
    /** Sort state. */
    readonly sort: WritableSignal<SortState>;

    /** Text filter, ignoring case and accents. */
    readonly filter: WritableSignal<string>;

    /** Function that picks the rows kept beyond the text, or `null` for all. */
    readonly where: WritableSignal<TableRowFilter<T> | null>;

    /** Rows per page, or `0` for one page. */
    readonly pageSize: WritableSignal<number>;

    /** Index of the page asked for. Resets as the sort, filter or page size changes. */
    readonly pageIndex: WritableSignal<number>;

    /** Selection the select column reads and drives. */
    readonly selection: SelectionModel<T>;

    /** All the rows. */
    readonly all: Signal<readonly T[]>;

    /** Rows the filters keep, unsorted. */
    readonly filtered: Signal<readonly T[]>;

    /** Rows kept, sorted. */
    readonly sorted: Signal<readonly T[]>;

    /** Number of rows kept. */
    readonly total: Signal<number>;

    /** Number of pages, at least one. */
    readonly pageCount: Signal<number>;

    /** Index of the page shown, clamped to the last page. */
    readonly page: Signal<number>;

    /** Index of the page's first row among the rows kept. */
    readonly offset: Signal<number>;

    /** Rows on the page. */
    readonly rows: Signal<readonly T[]>;

    /** Rows that select-all covers. */
    readonly selectAllRows: Signal<readonly T[]>;

    constructor(options: TableViewOptions<T>) {
        const read = options.data;
        this.all = computed(() => read() ?? []);
        this.sort = signal(options.sort ?? NO_SORT);
        this.filter = signal(options.filter ?? '');
        this.where = signal(options.where ?? null);
        this.pageSize = signal(Math.max(0, options.pageSize ?? 0));
        this.pageIndex = linkedSignal<unknown, number>({
            source: () => [this.sort(), this.filter(), this.where(), this.pageSize()],
            computation: () => 0
        });
        const selection = options.selection;
        this.selection =
            selection instanceof SelectionModel
                ? selection
                : new SelectionModel<T>(selection !== 'single');

        const accessor = (name: string): TableAccessor<T> =>
            options.sortBy?.[name] ?? (row => (row as Record<string, unknown>)[name]);
        const compare = options.compare ?? compareTableValues;

        this.filtered = computed(() => {
            const text = fold(this.filter().trim());
            const where = this.where();
            const filterBy = options.filterBy;
            const matches = (row: T): boolean => {
                if (!text) return true;
                if (typeof filterBy === 'function') return filterBy(row, text);
                const values = filterBy
                    ? filterBy.map(name => accessor(name)(row))
                    : searchable(row);
                return values.some(value => {
                    if (isEmpty(value)) return false;
                    const shown = value instanceof Date ? value.toISOString() : String(value);
                    return fold(shown).includes(text);
                });
            };
            return this.all().filter(row => (!where || where(row)) && matches(row));
        });

        this.sorted = computed(() => {
            const rows = this.filtered();
            const { active, direction } = this.sort();
            if (!active || !direction) return rows;
            const read = accessor(active);
            const sign = direction === 'asc' ? 1 : -1;
            // Read once per row, not per comparison.
            return rows
                .map((row, index) => ({ row, index, value: read(row) }))
                .sort((first, second) => {
                    const firstEmpty = isEmpty(first.value);
                    const secondEmpty = isEmpty(second.value);
                    if (firstEmpty || secondEmpty) {
                        // Empty values last, in their original order.
                        if (firstEmpty && secondEmpty) return first.index - second.index;
                        return firstEmpty ? 1 : -1;
                    }
                    return sign * compare(first.value, second.value) || first.index - second.index;
                })
                .map(entry => entry.row);
        });

        this.total = computed(() => this.filtered().length);
        // Whole rows per page: a fraction rounds down, and no number or no end is one page.
        const pageRows = computed(() => {
            const size = Math.floor(this.pageSize());
            return Number.isFinite(size) && size > 0 ? size : 0;
        });
        this.pageCount = computed(() => {
            const size = pageRows();
            return size > 0 ? Math.max(1, Math.ceil(this.total() / size)) : 1;
        });
        this.page = computed(() => {
            const index = Math.floor(this.pageIndex());
            return Number.isNaN(index) ? 0 : clamp(index, 0, this.pageCount() - 1);
        });
        this.offset = computed(() => this.page() * pageRows());
        this.rows = computed(() => {
            const size = pageRows();
            const rows = this.sorted();
            return size > 0 ? rows.slice(this.offset(), this.offset() + size) : rows;
        });
        this.selectAllRows = computed(() =>
            options.selectAll === 'filtered' ? this.sorted() : this.rows()
        );
    }

    /** Applies a paginator's event. */
    setPage(event: { readonly pageIndex: number; readonly pageSize?: number }): void {
        if (event.pageSize !== undefined) this.pageSize.set(Math.max(0, event.pageSize));
        this.pageIndex.set(event.pageIndex);
    }

    /** Clears the filter and returns to the first page. */
    clearFilters(): void {
        this.filter.set('');
        this.where.set(null);
        this.pageIndex.set(0);
    }
}

/** Creates a {@link TableView} of rows. */
export function tableView<T>(options: TableViewOptions<T>): TableView<T> {
    return new TableView(options);
}
