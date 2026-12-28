import { defineConfig } from '@durusu/base/config';
import { DividerPosition } from './divider-types';

/** Object that can be used to configure the default options for dividers. */
export interface DividerConfig {
    /** Whether a horizontal divider with no `inset` starts at a list's text. */
    inset: boolean;
    /** Where the label sits when a divider has no `labelAlign`. */
    labelAlign: DividerPosition;
}

/** Config definition for dividers. */
const dividerConfig = defineConfig<DividerConfig>('DividerConfig', {
    inset: false,
    labelAlign: 'center'
});

/** Provides the default options for dividers. Nested providers merge with their parents. */
export const provideDividerConfig = dividerConfig.provide;

/**
 * Injects the current divider config.
 * @docs-private
 */
export const injectDividerConfig = dividerConfig.inject;
