import { defineConfig } from '@durusu/base/config';
import { Size } from '@durusu/ui/common';
import { RatingPrecision, RatingStarLabel, RatingValueText } from './rating-types';

/** Object that can be used to configure the default options for the rating. */
export interface RatingConfig {
    /** Number of stars. Defaults to `5`. */
    max: number;

    /** Size of the stars. Defaults to `'medium'`. */
    size: Size;

    /** Input precision: `full` or `half`. Defaults to `full`. */
    precision: RatingPrecision;

    /** Whether choosing the current score again clears it. Defaults to `false`. */
    resettable: boolean;

    /** Whether the value shows as a number beside the stars. Defaults to `false`. */
    showValue: boolean;

    /** Function that names each radio by its score. Defaults to "3 of 5". */
    starLabel: RatingStarLabel;

    /** Function that words a read-only rating's value. Defaults to "4.2 out of 5". */
    valueText: RatingValueText;
}

/** Config definition for the rating. */
const ratingConfig = defineConfig<RatingConfig>('RatingConfig', {
    max: 5,
    size: 'medium',
    precision: 'full',
    resettable: false,
    showValue: false,
    starLabel: (score, max) => `${String(score)} of ${String(max)}`,
    valueText: (value, max) => `${String(value)} out of ${String(max)}`
});

/** Provides the default options for the rating. Nested providers merge with their parents. */
export const provideRatingConfig = ratingConfig.provide;

/** 
 * Injects the current rating config. 
 * @docs-private 
 */
export const injectRatingConfig = ratingConfig.inject;
