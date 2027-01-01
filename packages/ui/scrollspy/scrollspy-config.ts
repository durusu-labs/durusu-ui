import { defineConfig } from '@durusu/base/config';

/** Object that can be used to configure the default options for the scrollspy. */
export interface ScrollspyConfig {
    /** Distance below `offset` of the line a section's top must pass, in px, `rem` or `%`. */
    activationLine: number | string;
    /** Height in pixels of a sticky header over the container's top. */
    offset: number;
    /** Whether following a link writes `#id` to the address. */
    updateHash: boolean;
}

/** Config definition for the scrollspy. */
const scrollspyConfig = defineConfig<ScrollspyConfig>('ScrollspyConfig', {
    activationLine: '4rem',
    offset: 0,
    updateHash: true
});

/** Provides the default options for the scrollspy. Nested providers merge with their parents. */
export const provideScrollspyConfig = scrollspyConfig.provide;

/**
 * Injects the current scrollspy config.
 * @docs-private
 */
export const injectScrollspyConfig = scrollspyConfig.inject;
