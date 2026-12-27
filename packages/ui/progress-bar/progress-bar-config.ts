import { defineConfig } from '@durusu/base/config';
import { ProgressDefaults } from '@durusu/base/progress';
import { Color } from '@durusu/ui/common';

/** Object that can be used to configure the default options for the progress bar. */
export interface ProgressBarConfig extends ProgressDefaults {
    /** Colour of the fill. Defaults to `'primary'`. */
    color: Color;
}

/** Config definition for the progress bar. */
const progressBarConfig = defineConfig<ProgressBarConfig>('ProgressBarConfig', {
    color: 'primary',
    valueText: undefined
});

/** Provides the default options for the progress bar. Nested providers merge with their parents. */
export const provideProgressBarConfig = progressBarConfig.provide;

/**
 * Injects the current progress bar config.
 * @docs-private
 */
export const injectProgressBarConfig = progressBarConfig.inject;
