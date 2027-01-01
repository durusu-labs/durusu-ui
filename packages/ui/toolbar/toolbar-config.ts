import { defineConfig } from '@durusu/base/config';

/** Object that can be used to configure the default options for the toolbar. */
export interface ToolbarConfig {
    /** Whether the arrow keys wrap around the ends. Defaults to `true`. */
    wrap: boolean;
    /** Label of the "More" button. Defaults to `'More'`. */
    moreLabel: string;
}

/** Config definition for the toolbar. */
const toolbarConfig = defineConfig<ToolbarConfig>('ToolbarConfig', {
    wrap: true,
    moreLabel: 'More'
});

/** Provides the default options for the toolbar. Nested providers merge with their parents. */
export const provideToolbarConfig = toolbarConfig.provide;

/**
 * Injects the current toolbar config.
 * @docs-private
 */
export const injectToolbarConfig = toolbarConfig.inject;
