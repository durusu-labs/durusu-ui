import { defineConfig } from '@durusu/base/config';

/** Object that can be used to configure the default options for the toolbar. */
export interface ToolbarConfig {
    /** Whether the arrow keys wrap around the ends. Defaults to `true`. */
    wrap: boolean;
}

/** Config definition for the toolbar. */
const toolbarConfig = defineConfig<ToolbarConfig>('ToolbarConfig', {
    wrap: true
});

/** Provides the default options for the toolbar. Nested providers merge with their parents. */
export const provideToolbarConfig = toolbarConfig.provide;

/**
 * Injects the current toolbar config.
 * @docs-private
 */
export const injectToolbarConfig = toolbarConfig.inject;

/** Text used by the toolbar, provided separately for localization. */
export interface ToolbarLabels {
    /** Name of the "More" button and its menu. Defaults to `'More'`. */
    more: string;
}

/** Label definition for the toolbar. */
const toolbarLabels = defineConfig<ToolbarLabels>('ToolbarLabels', {
    more: 'More'
});

/** Provides the toolbar labels. Nested providers merge with their parents. */
export const provideToolbarLabels = toolbarLabels.provide;

/**
 * Injects the current toolbar labels.
 * @docs-private
 */
export const injectToolbarLabels = toolbarLabels.inject;
