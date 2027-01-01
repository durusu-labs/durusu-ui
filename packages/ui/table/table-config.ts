import { defineConfig } from '@durusu/base/config';
import { TableDividers } from './table-types';

/** Object that can be used to configure the default options for tables. */
export interface TableConfig {
    /** Dividers between the body rows. Defaults to `'full'`. */
    dividers: TableDividers;

    /** Whether every other body row is shaded. Defaults to `false`. */
    striped: boolean;
}

/** Object that can be used to configure the default options for text columns. */
export interface TextColumnConfig {
    /** Returns a column's header text from its name. Defaults to capitalizing it. */
    headerText: (name: string) => string;

    /** Returns a cell's value from a row. Defaults to the property of that name. */
    value: (row: unknown, name: string) => unknown;
}

/** Text used by tables, provided separately for localization. */
export interface TableLabels {
    /** Returns the name of a column's resize handle. */
    resizeColumn: (column: string) => string;

    /** Returns the value text of a resize handle from the width in pixels. */
    columnWidth: (pixels: number) => string;

    /** Text of the column picker's button, and the name of its panel. Defaults to `'Columns'`. */
    columns: string;

    /** Returns the name of the column picker's move-up button. */
    moveColumnUp: (column: string) => string;

    /** Returns the name of the column picker's move-down button. */
    moveColumnDown: (column: string) => string;

    /** Text of the column picker's reset button. Defaults to `'Reset columns'`. */
    resetColumns: string;

    /** Name of a select column's select-all checkbox. Defaults to `'Select all rows'`. */
    selectAll: string;

    /** Name of each row's checkbox or radio in a select column. Defaults to `'Select row'`. */
    selectRow: string;

    /** Name of a select column's header without select-all. Defaults to `'Select'`. */
    selectColumn: string;

    /** Description of a sort header's button. Defaults to `'Sort'`. */
    sort: string;
}

/** Config definition for the table. */
const tableConfig = defineConfig<TableConfig>('TableConfig', {
    dividers: 'full',
    striped: false
});

/** Config definition for the text column. */
const textColumnConfig = defineConfig<TextColumnConfig>('TextColumnConfig', {
    headerText: name => name.charAt(0).toUpperCase() + name.slice(1),
    value: (row, name) =>
        row !== null && typeof row === 'object' ? (row as Record<string, unknown>)[name] : undefined
});

/** Label definition for the table. */
const tableLabels = defineConfig<TableLabels>('TableLabels', {
    resizeColumn: column => `Resize ${column} column`,
    columnWidth: pixels => `${String(pixels)} pixels`,
    columns: 'Columns',
    moveColumnUp: column => `Move ${column} up`,
    moveColumnDown: column => `Move ${column} down`,
    resetColumns: 'Reset columns',
    selectAll: 'Select all rows',
    selectRow: 'Select row',
    selectColumn: 'Select',
    sort: 'Sort'
});

/** Provides the default options for tables. Nested providers merge with their parents. */
export const provideTableConfig = tableConfig.provide;

/**
 * Injects the current table config.
 * @docs-private
 */
export const injectTableConfig = tableConfig.inject;

/** Provides the default options for text columns. Nested providers merge with their parents. */
export const provideTextColumnConfig = textColumnConfig.provide;

/**
 * Injects the current text column config.
 * @docs-private
 */
export const injectTextColumnConfig = textColumnConfig.inject;

/** Provides the table labels. Nested providers merge with their parents. */
export const provideTableLabels = tableLabels.provide;

/**
 * Injects the current table labels.
 * @docs-private
 */
export const injectTableLabels = tableLabels.inject;
