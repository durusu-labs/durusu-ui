import { defineConfig } from '@durusu/base/config';
import { ShowErrors } from '@durusu/base/forms';
import { Size } from '@durusu/ui/common';

/** Object that can be used to configure the default options for the treeselect. */
export interface TreeselectConfig {
    /** Classes added to the overlay pane. Defaults to none. */
    panelClass: string | readonly string[];

    /** Whether a clear button shows once there is a choice. Defaults to `false`. */
    showClear: boolean;

    /** Whether a single treeselect shows the chosen node's path. Defaults to `false`. */
    showPath: boolean;

    /** Whether a fully checked parent shows as one chip. Defaults to `true`. */
    groupChips: boolean;

    /** When an invalid treeselect shows its errors. Defaults to `'touched'`. */
    showErrors: ShowErrors;

    /** Size of the treeselect's box, outside a field that sets one. Defaults to `'medium'`. */
    size: Size;
}

/** Text used by the treeselect, provided separately for localization. */
export interface TreeselectLabels {
    /** Label of the clear button. Defaults to `'Clear selection'`. */
    clear: string;

    /** Text shown while loading with no nodes yet. Defaults to `'Loading…'`. */
    loading: string;

    /** Label of the chips. Defaults to `'Chosen'`. */
    chips: string;

    /** Function that describes a multiple treeselect's choice. Defaults to `'N selected'`. */
    selectedCount: (count: number) => string;

    /** Function that joins a node's path for `showPath`. Defaults to joining with `' / '`. */
    path: (labels: readonly string[]) => string;
}

/** Config definition for the treeselect. */
const treeselectConfig = defineConfig<TreeselectConfig>('TreeselectConfig', {
    panelClass: [],
    showClear: false,
    showPath: false,
    groupChips: true,
    showErrors: 'touched',
    size: 'medium'
});

/** Label definition for the treeselect. */
const treeselectLabels = defineConfig<TreeselectLabels>('TreeselectLabels', {
    clear: 'Clear selection',
    loading: 'Loading…',
    chips: 'Chosen',
    selectedCount: count => `${String(count)} selected`,
    path: labels => labels.join(' / ')
});

/**
 * Provides the default options for the treeselect. Nested providers merge with their
 * parents.
 */
export const provideTreeselectConfig = treeselectConfig.provide;

/** Provides the treeselect labels. Nested providers merge with their parents. */
export const provideTreeselectLabels = treeselectLabels.provide;

/**
 * Injects the current treeselect config.
 * @docs-private
 */
export const injectTreeselectConfig = treeselectConfig.inject;

/**
 * Injects the current treeselect labels.
 * @docs-private
 */
export const injectTreeselectLabels = treeselectLabels.inject;
