import { defineConfig } from '@durusu/base/config';
import { PicklistSide } from './picklist-types';

/** Object that can be used to configure the default options for the picklist. */
export interface PicklistConfig {
    /** Whether each list has a filter field. Defaults to `false`. */
    showFilter: boolean;

    /** Whether items drag between the lists and within a list that reorders. Defaults to `false`. */
    dragDrop: boolean;

    /**
     * Which lists have reorder buttons and Alt+arrow keys: both, one or neither. Defaults to
     * `true`, both.
     */
    reorder: boolean | PicklistSide;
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

    /** Name of the button that moves a list's selection up. Defaults to `'Move up'`. */
    moveUp: string;

    /** Name of the button that moves a list's selection to its top. Defaults to `'Move to top'`. */
    moveTop: string;

    /** Name of the button that moves a list's selection down. Defaults to `'Move down'`. */
    moveDown: string;

    /** Name of the button that moves a list's selection to its end. Defaults to `'Move to bottom'`. */
    moveBottom: string;

    /** Name and placeholder of a list's filter field. Defaults to `Filter ${list}`. */
    filter: (list: string) => string;

    /** Text of an empty list. Defaults to `'No items'`. */
    empty: string;

    /** Text of a list its filter leaves empty. Defaults to `'No matches'`. */
    noMatches: string;

    /** Announcement as items move. Defaults to `${count} items added to ${list}`. */
    moved: (count: number, list: string) => string;

    /** Announcement as a list's order changes. Defaults to `${list} reordered`. */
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
    moveTop: 'Move to top',
    moveDown: 'Move down',
    moveBottom: 'Move to bottom',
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
