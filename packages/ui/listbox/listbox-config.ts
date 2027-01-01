import { defineConfig } from '@durusu/base/config';
import { ShowErrors } from '@durusu/base/forms';

/** Object that can be used to configure the default options for listboxes. */
export interface ListboxConfig {
    /** Whether a single listbox chooses the row the keys move to. Defaults to `true`. */
    selectionFollowsFocus: boolean;

    /** When an invalid listbox shows its errors. Defaults to `'touched'`. */
    showErrors: ShowErrors;
}

/** Text used by listboxes, provided separately for localization. */
export interface ListboxLabels {
    /** Shown in place of the rows while `loading`. Defaults to `'Loading…'`. */
    loading: string;

    /** Shown in place of the rows when there are none. Defaults to `'No options'`. */
    empty: string;

    /** Label of the box that chooses every row. Defaults to `'Select all'`. */
    selectAll: string;

    /** Function that words the announcement when a multiple listbox reaches its `maxLength`. */
    limit: (max: number) => string;
}

/** Config definition for listboxes. */
const listboxConfig = defineConfig<ListboxConfig>('ListboxConfig', {
    selectionFollowsFocus: true,
    showErrors: 'touched'
});

/** Label definition for listboxes. */
const listboxLabels = defineConfig<ListboxLabels>('ListboxLabels', {
    loading: 'Loading…',
    empty: 'No options',
    selectAll: 'Select all',
    limit: max => `Limit reached: up to ${String(max)} can be chosen`
});

/** Provides the default options for listboxes. Nested providers merge with their parents. */
export const provideListboxConfig = listboxConfig.provide;

/** Provides the listbox labels. Nested providers merge with their parents. */
export const provideListboxLabels = listboxLabels.provide;

/**
 * Injects the current listbox config.
 * @docs-private
 */
export const injectListboxConfig = listboxConfig.inject;

/**
 * Injects the current listbox labels.
 * @docs-private
 */
export const injectListboxLabels = listboxLabels.inject;
