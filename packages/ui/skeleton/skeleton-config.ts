import { defineConfig } from '@durusu/base/config';
import { SkeletonAnimation, SkeletonShape } from './skeleton-types';

/** Object that can be used to configure the default options for skeletons. */
export interface SkeletonConfig {
    /** Shape of a skeleton. Defaults to `'text'`. */
    shape: SkeletonShape;
    /** Animation of a skeleton. Defaults to `'shimmer'`. */
    animation: SkeletonAnimation;
}

/** Text used by skeletons, provided separately for localization. */
export interface SkeletonLabels {
    /** Label of a skeleton group. Defaults to `'Loading'`. */
    loading: string;
}

/** Config definition for the skeleton. */
const skeletonConfig = defineConfig<SkeletonConfig>('SkeletonConfig', {
    shape: 'text',
    animation: 'shimmer'
});

/** Label definition for the skeleton. */
const skeletonLabels = defineConfig<SkeletonLabels>('SkeletonLabels', {
    loading: 'Loading'
});

/** Provides the default options for skeletons. Nested providers merge with their parents. */
export const provideSkeletonConfig = skeletonConfig.provide;

/** Provides the skeleton labels. Nested providers merge with their parents. */
export const provideSkeletonLabels = skeletonLabels.provide;

/**
 * Injects the current skeleton config.
 * @docs-private
 */
export const injectSkeletonConfig = skeletonConfig.inject;

/**
 * Injects the current skeleton labels.
 * @docs-private
 */
export const injectSkeletonLabels = skeletonLabels.inject;
