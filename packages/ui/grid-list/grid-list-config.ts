import { InjectionToken } from '@angular/core';
import { defineConfig } from '@durusu/base/config';
import { GridListMediaRatio, GridListParent, GridListRole } from './grid-list-types';

/** Object that can be used to configure the default options for grid lists. */
export interface GridListConfig {
    /** Narrowest width of a column. `null` gives exactly `cols`, collapsed on narrow lists. */
    minColumnWidth: number | string | null;
    /** Ratio of every tile's media, width to height. `null` uses the `media-ratio` token. */
    mediaRatio: GridListMediaRatio | null;
    /** Whether later tiles fill gaps that spans leave earlier on, out of order. */
    dense: boolean;
    /** Whether the tiles are options that a click selects, each with a checkbox. */
    selectable: boolean;
    /** Role of the list: `list`, a list of tiles, or `none`, a layout only. */
    role: GridListRole;
}

/** Config definition for grid lists. */
const gridListConfig = defineConfig<GridListConfig>('GridListConfig', {
    minColumnWidth: null,
    mediaRatio: null,
    dense: false,
    selectable: false,
    role: 'list'
});

/** Provides the default options for grid lists. Nested providers merge with their parents. */
export const provideGridListConfig = gridListConfig.provide;

/**
 * Injects the current grid list config.
 * @docs-private
 */
export const injectGridListConfig = gridListConfig.inject;

/**
 * Injection token that provides the list a tile is in. Tiles provide `null`, so nested tiles
 * outside a list join none.
 * @docs-private
 */
export const DURUSU_GRID_LIST = new InjectionToken<GridListParent | null>('DURUSU_GRID_LIST');
