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
}

/** Config definition for the rating. */
const ratingConfig = defineConfig<RatingConfig>('RatingConfig', {
    max: 5,
    size: 'medium',
    precision: 'full',
    resettable: false,
    showValue: false
});

/** Provides the default options for the rating. Nested providers merge with their parents. */
export const provideRatingConfig = ratingConfig.provide;

/**
 * Injects the current rating config.
 * @docs-private
 */
export const injectRatingConfig = ratingConfig.inject;

/** Text used by the rating, provided separately for localization. */
export interface RatingLabels {
    /** Names each radio by its score. Defaults to "3 of 5". */
    star: RatingStarLabel;

    /** Words a read-only rating's value. Defaults to "4.2 out of 5". */
    value: RatingValueText;
}

/** Label definition for the rating. */
const ratingLabels = defineConfig<RatingLabels>('RatingLabels', {
    star: (score, max) => `${String(score)} of ${String(max)}`,
    value: (value, max) => `${String(value)} out of ${String(max)}`
});

/** Provides the rating labels. Nested providers merge with their parents. */
export const provideRatingLabels = ratingLabels.provide;

/**
 * Injects the current rating labels.
 * @docs-private
 */
export const injectRatingLabels = ratingLabels.inject;
