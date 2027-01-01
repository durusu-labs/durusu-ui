import { DestroyRef, InjectionToken, Signal, TemplateRef } from '@angular/core';
import { outsideTableError } from './table-errors';
import { TableView } from './table-view';

/** Context of a cell, row and detail template. */
export interface CellContext<T> {
    /** The row. */
    $implicit: T;
    /** Index of the row in the rows shown. */
    index: number;
    /** Number of rows shown. */
    count: number;
    /** Whether the row is the first shown. */
    first: boolean;
    /** Whether the row is the last shown. */
    last: boolean;
    /** Whether the row's index is even. */
    even: boolean;
    /** Whether the row's index is odd. */
    odd: boolean;
}

/** Possible alignments of a column's content. */
export type ColumnAlign = 'start' | 'center' | 'end';

/** Function that returns a body row's classes. */
export type RowClasses<T> = (row: T, index: number) => string | readonly string[] | undefined;

/** Event emitted when a column resize ends. */
export interface ColumnResizeEvent {
    /** Name of the column. */
    readonly column: string;
    /** Width of the column in pixels, or `null` once reset. */
    readonly width: number | null;
}

/** Column, as the table sees it. Custom columns implement it too. */
export interface TableColumn<T = unknown> {
    /** Name the column is referred to by, in the table's `columns`. */
    readonly name: Signal<string>;
    /** Place of the content in every cell of the column: header, body and footer. */
    readonly align: Signal<ColumnAlign>;
    /** Whether the column sticks to the start edge as the table scrolls sideways. */
    readonly sticky: Signal<boolean>;
    /** Whether the column sticks to the end edge. */
    readonly stickyEnd: Signal<boolean>;
    /** Returns a class-safe form of the name. */
    cssName(): string;
    /** Returns the template of the header cell, or `null` for an empty cell. */
    headerTemplate(): TemplateRef<unknown> | null;
    /** Returns the template of the body cells, or `null` for empty cells. */
    cellTemplate(): TemplateRef<CellContext<T>> | null;
    /** Returns the template of the footer cell, or `null` for an empty cell. */
    footerTemplate(): TemplateRef<unknown> | null;
    /** Returns whether the column holds a row as selected. Only select columns implement it. */
    isRowSelected?(row: T): boolean;
    /** Returns the name of the column in a column picker and on its resize handle. */
    label?(): string | undefined;
    /** Returns whether a column picker may hide the column. Defaults to `true`. */
    hideable?(): boolean;
    /** Returns whether the column can be resized. Defaults to the table's `resizableColumns`. */
    resizable?(): boolean | undefined;
    /** Returns the narrowest width of the column, resized, in pixels. */
    minWidth?(): number | undefined;
    /** Returns the widest width of the column, resized, in pixels. */
    maxWidth?(): number | undefined;
}

/** Returns the display name of a column. */
export function columnLabel(column: {
    readonly name: Signal<string>;
    label?(): string | undefined;
}): string {
    const label = column.label?.();
    if (label) return label;
    const name = column.name();
    return name.charAt(0).toUpperCase() + name.slice(1);
}

/** Possible sections of a table, which a row or a cell belongs to. */
export type TableSection = 'header' | 'body' | 'footer';

/** Row definition, as the table sees it. */
export interface TableRowDef<T = unknown> {
    /** Section of the table the row belongs to. */
    readonly section: TableSection;
    /** Template of the row's cells, when the row was declared as a template. */
    readonly template?: TemplateRef<CellContext<T>> | null;
    /** Names of the columns the row shows, or `undefined` for the table's. */
    readonly columns: Signal<readonly string[] | undefined>;
    /** Function that picks the body rows this definition is for. Body rows only. */
    readonly predicate: Signal<((index: number, row: T) => boolean) | undefined>;
    /** Whether the row sticks to its edge. Header and footer rows only. */
    readonly sticky: Signal<boolean>;
}

/** Table, as its columns and rows see it. */
export interface TableHost {
    /** Takes a column into the table. */
    register(column: TableColumn<never>): void;
    /** Gives up a column that has gone. */
    unregister(column: TableColumn<never>): void;
    /** Takes a row definition into the table. */
    registerRow(row: TableRowDef<never>): void;
    /** Gives up a row definition that has gone. */
    unregisterRow(row: TableRowDef<never>): void;
    /** Returns whether the table is a native `<table>`. */
    isNative(): boolean;
    /** Rows shown. */
    readonly rows: Signal<readonly unknown[]>;
    /** Whether only the rows in view render. */
    readonly virtual: Signal<boolean>;
    /** Index in `rows` of the first body row rendered, past `0` as a virtual table scrolls. */
    readonly firstRendered: Signal<number>;
    /** Rows that select-all covers. */
    readonly selectAllRows?: Signal<readonly unknown[]>;
    /** View of the table, if any. */
    readonly view?: Signal<TableView<unknown> | undefined>;
    /** Returns whether a row shows its detail row. */
    isRowExpanded(row: unknown): boolean;
    /** Returns the ID of a row's detail row while it shows, or `null`. */
    detailId(row: unknown): string | null;
}

/** Injection token that provides the table to its columns and rows. */
export const TABLE_HOST = new InjectionToken<TableHost>('TableHost');

/** Returns a class-safe form of a column's name. */
export function columnCssName(name: string): string {
    return name.replace(/[^a-z0-9_-]/gi, '-');
}

/** Registers a column with its table. Called from `ngOnInit`, once `name` is set. */
export function joinTable(
    table: TableHost | null,
    column: TableColumn<never>,
    errorName: string,
    destroyRef: DestroyRef
): void {
    if (!table) throw outsideTableError(errorName);
    table.register(column);
    destroyRef.onDestroy(() => table.unregister(column));
}

/** Takes a row definition into its table, and gives it up when the row goes. */
export function joinTableRow(
    table: TableHost | null,
    row: TableRowDef<never>,
    errorName: string,
    destroyRef: DestroyRef
): void {
    if (!table) throw outsideTableError(errorName);
    table.registerRow(row);
    destroyRef.onDestroy(() => table.unregisterRow(row));
}
