import { defineConfig } from '@durusu/base/config';

/** Object that can be used to configure the default options for the picklist. */
export interface PicklistConfig {
    /** Whether each list has a filter field. Defaults to `false`. */
    showFilter: boolean;

    /** Whether items drag between the lists and within the target. Defaults to `false`. */
    dragDrop: boolean;

    /** Whether the target has reorder buttons and Alt+arrow keys. Defaults to `true`. */
    reorder: boolean;
}

/** Text used by the picklist, provided separately for localization. */
export interface PicklistLabels {
    /** Source list's heading when `sourceLabel` is not set. Defaults to `'Available'`. */
    source: string;

    /** Target list's heading when `targetLabel` is not set. Defaults to `'Selected'`. */
    target: string;

    /** Name of the group of move buttons. Defaults to `'Move items'`. */
    transfer: string;

    /** Name of the button that moves a list's selection. Defaults to `Move selected to ${list}`. */
    moveSelectedTo: (list: string) => string;

    /** Name of the button that moves every item shown. Defaults to `Move all to ${list}`. */
    moveAllTo: (list: string) => string;

    /** Name of the group of reorder buttons. Defaults to `Reorder ${list}`. */
    reorder: (list: string) => string;

    /** Name of the button that moves the target's selection up. Defaults to `'Move up'`. */
    moveUp: string;

    /** Name of the button that moves the target's selection down. Defaults to `'Move down'`. */
    moveDown: string;

    /** Name and placeholder of a list's filter field. Defaults to `Filter ${list}`. */
    filter: (list: string) => string;

    /** Text of an empty list. Defaults to `'No items'`. */
    empty: string;

    /** Text of a list its filter leaves empty. Defaults to `'No matches'`. */
    noMatches: string;

    /** Announcement as items move. Defaults to `${count} items added to ${list}`. */
    moved: (count: number, list: string) => string;

    /** Announcement as the target's order changes. Defaults to `${list} reordered`. */
    reordered: (list: string) => string;
}

/** Config definition for the picklist. */
const picklistConfig = defineConfig<PicklistConfig>('PicklistConfig', {
    showFilter: false,
    dragDrop: false,
    reorder: true
});

/** Label definition for the picklist. */
const picklistLabels = defineConfig<PicklistLabels>('PicklistLabels', {
    source: 'Available',
    target: 'Selected',
    transfer: 'Move items',
    moveSelectedTo: list => `Move selected to ${list}`,
    moveAllTo: list => `Move all to ${list}`,
    reorder: list => `Reorder ${list}`,
    moveUp: 'Move up',
    moveDown: 'Move down',
    filter: list => `Filter ${list}`,
    empty: 'No items',
    noMatches: 'No matches',
    moved: (count, list) => `${String(count)} ${count === 1 ? 'item' : 'items'} added to ${list}`,
    reordered: list => `${list} reordered`
});

/** Provides the default options for the picklist. Nested providers merge with their parents. */
export const providePicklistConfig = picklistConfig.provide;

/** Provides the picklist labels. Nested providers merge with their parents. */
export const providePicklistLabels = picklistLabels.provide;

/**
 * Injects the current picklist config.
 * @docs-private
 */
export const injectPicklistConfig = picklistConfig.inject;

/**
 * Injects the current picklist labels.
 * @docs-private
 */
export const injectPicklistLabels = picklistLabels.inject;
