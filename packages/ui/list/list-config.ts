import { defineConfig } from '@durusu/base/config';
import { ListDividers, ListLayout } from './list-types';

/** Object that can be used to configure the default options for lists. */
export interface ListConfig {
    /** Dividers between items. Defaults to `'none'`. */
    dividers: ListDividers;

    /** Layout of a description list. Defaults to `'stacked'`. */
    layout: ListLayout;
}

/** Config definition for lists. */
const listConfig = defineConfig<ListConfig>('ListConfig', {
    dividers: 'none',
    layout: 'stacked'
});

/** Provides the default options for lists. Nested providers merge with their parents. */
export const provideListConfig = listConfig.provide;

/**
 * Injects the current list config.
 * @docs-private
 */
export const injectListConfig = listConfig.inject;
