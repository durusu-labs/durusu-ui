import { defineConfig } from '@durusu/base/config';
import { ProgressDefaults } from '@durusu/base/progress';
import { Size } from '@durusu/ui/common';
import { CircularProgressColor } from './circular-progress-types';

/** Object that can be used to configure the default options for the circular progress. */
export interface CircularProgressConfig extends ProgressDefaults {
    /** Colour of the arc. Defaults to `'primary'`. */
    color: CircularProgressColor;

    /** Size of the circular progress. Defaults to `'medium'`. */
    size: Size;
}

/** Config definition for the circular progress. */
const circularProgressConfig = defineConfig<CircularProgressConfig>('CircularProgressConfig', {
    color: 'primary',
    size: 'medium',
    valueText: undefined
});

/**
 * Provides the default options for the circular progress. Nested providers merge with their
 * parents.
 */
export const provideCircularProgressConfig = circularProgressConfig.provide;

/**
 * Injects the current circular progress config.
 * @docs-private
 */
export const injectCircularProgressConfig = circularProgressConfig.inject;
