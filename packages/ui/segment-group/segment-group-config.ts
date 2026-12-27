import { defineConfig } from '@durusu/base/config';
import { Size } from '@durusu/ui/common';

/** Object that can be used to configure the default options for segment groups. */
export interface SegmentGroupConfig {
    /** Size of a segment group. Defaults to `'medium'`. */
    size: Size;
}

/** Config definition for segment groups. */
const segmentGroupConfig = defineConfig<SegmentGroupConfig>('SegmentGroupConfig', {
    size: 'medium'
});

/** Provides the default options for segment groups. Nested providers merge with their parents. */
export const provideSegmentGroupConfig = segmentGroupConfig.provide;

/**
 * Injects the current segment group config.
 * @docs-private
 */
export const injectSegmentGroupConfig = segmentGroupConfig.inject;
