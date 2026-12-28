import { defineConfig } from '@durusu/base/config';
import { TreeviewFilterMode, TreeviewSelectionMode } from './treeview-types';

/** Object that can be used to configure the default options for the treeview. */
export interface TreeviewConfig {
    /** Selection mode of the treeview. Defaults to `'single'`. */
    selectionMode: TreeviewSelectionMode;

    /** Whether the treeview shows a filter field. Defaults to `false`. */
    showFilter: boolean;

    /** Whether a selected row shows a check in `single` mode. Defaults to `false`. */
    showCheckmark: boolean;

    /** Filter mode of the treeview. Defaults to `'lenient'`. */
    filterMode: TreeviewFilterMode;
}

/** Text used by the treeview, provided separately for localization. */
export interface TreeviewLabels {
    /** Name and placeholder of the filter field. Defaults to `Filter <name>`. */
    filter: (tree: string) => string;

    /** Text shown when the tree has no nodes. Defaults to `'Nothing here'`. */
    empty: string;

    /** Text shown when the filter matches nothing. Defaults to `'No matches'`. */
    noMatches: string;

    /** Accessible name of a loading node's spinner. Defaults to `'Loading'`. */
    loading: string;
}

/** Config definition for the treeview. */
const treeviewConfig = defineConfig<TreeviewConfig>('TreeviewConfig', {
    selectionMode: 'single',
    showFilter: false,
    showCheckmark: false,
    filterMode: 'lenient'
});

/** Label definition for the treeview. */
const treeviewLabels = defineConfig<TreeviewLabels>('TreeviewLabels', {
    filter: tree => (tree ? `Filter ${tree}` : 'Filter'),
    empty: 'Nothing here',
    noMatches: 'No matches',
    loading: 'Loading'
});

/** Provides the default options for the treeview. Nested providers merge with their parents. */
export const provideTreeviewConfig = treeviewConfig.provide;

/** Provides the treeview labels. Nested providers merge with their parents. */
export const provideTreeviewLabels = treeviewLabels.provide;

/** 
 * Injects the current treeview config. 
 * @docs-private 
 */
export const injectTreeviewConfig = treeviewConfig.inject;

/** 
 * Injects the current treeview labels. 
 * @docs-private 
 */
export const injectTreeviewLabels = treeviewLabels.inject;
