import { Signal } from '@angular/core';
import { GridTile } from './grid-tile';

/** Role of a grid list: a `list` of tiles, or `none` for layout only. */
export type GridListRole = 'list' | 'none';

/** Ratio of a tile's media, width to height: `'4:3'`, `'16/9'`, or a number such as `1.5`. */
export type GridListMediaRatio = number | string;

/** Event emitted when a tile of a selectable grid list is selected or deselected. */
export interface GridListSelectionChange<T = unknown> {
    /** The tile's `value`. */
    readonly value: T | undefined;
    /** Whether the tile is now selected. */
    readonly selected: boolean;
}

/**
 * What a tile reads from the list it is in.
 * @docs-private
 */
export interface GridListParent {
    /** The columns the list has now. */
    readonly columns: Signal<number>;
    /** The columns `cols` gives before collapsing, or `undefined` when as many fit. */
    readonly _fixedColumns: Signal<number | undefined>;
    /** The role each tile takes: `listitem`, `option`, or none. */
    readonly _itemRole: Signal<'listitem' | 'option' | null>;
    /** Whether its tiles are options that a click selects. */
    readonly _selectable: Signal<boolean>;
    /** The tile that takes Tab in a selectable list. */
    readonly _tabbable: Signal<GridTile | null>;
    /** Toggles a tile's selection on a click, unless a control in it was pressed. */
    _onClick(tile: GridTile, event: Event): void;
    /** Makes a tile the one that takes Tab, as focus moves to it. */
    _activate(tile: GridTile): void;
}
