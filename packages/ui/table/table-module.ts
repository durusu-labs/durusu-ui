import { NgModule } from '@angular/core';
import { ColumnPicker } from './column-picker';
import { SelectColumn } from './select-column';
import { Table } from './table';
import {
    Column,
    TableCell,
    TableFooterCell,
    TableHeaderCell,
    TableLoading,
    TableNoData,
    TableRowDetail,
    TableRowToggle
} from './table-column';
import { TableContainer } from './table-container';
import { TableRowDragHandle, TableRowReorder } from './table-reorder';
import { FooterRow, HeaderRow, Row, TableRow } from './table-row';
import { TableSort, TableSortHeader, TableSortIcon } from './table-sort-header';
import { TextColumn } from './text-column';

const TABLE_DECLARATIONS = [
    Table,
    TableContainer,
    Column,
    TableCell,
    TableHeaderCell,
    TableFooterCell,
    TextColumn,
    SelectColumn,
    HeaderRow,
    FooterRow,
    Row,
    TableRow,
    TableRowDetail,
    TableRowToggle,
    TableLoading,
    TableNoData,
    TableSort,
    TableSortHeader,
    TableSortIcon,
    TableRowReorder,
    TableRowDragHandle,
    ColumnPicker
];

/** Module that provides the table. */
@NgModule({
    imports: TABLE_DECLARATIONS,
    exports: TABLE_DECLARATIONS
})
export class TableModule {}
