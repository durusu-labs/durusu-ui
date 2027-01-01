import { defineConfig } from '@durusu/base/config';
import { Color } from '@durusu/ui/common';

/** Object that can be used to configure the default options for cursors. */
export interface CursorConfig {
    /** Color of the pointer and its tag. Defaults to `'primary'`. */
    color: Color;
}

/** Config definition for the cursor. */
const cursorConfig = defineConfig<CursorConfig>('CursorConfig', { color: 'primary' });

/** Provides the default options for cursors. Nested providers merge with their parents. */
export const provideCursorConfig = cursorConfig.provide;

/**
 * Injects the current cursor config.
 * @docs-private
 */
export const injectCursorConfig = cursorConfig.inject;
