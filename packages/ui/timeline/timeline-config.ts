import { defineConfig } from '@durusu/base/config';
import { Orientation } from '@durusu/ui/common';
import { TimelineAlign } from './timeline-types';

/** Object that can be used to configure the default options for the timeline. */
export interface TimelineConfig {
    /** Orientation of the timeline. Defaults to `'vertical'`. */
    orientation: Orientation;

    /** Side of the line that the content sits on. Defaults to `'start'`. */
    align: TimelineAlign;
}

/** Text used by the timeline, provided separately for localization. */
export interface TimelineLabels {
    /** Status text of a completed item. Defaults to `'Completed'`. */
    completed: string;

    /** Status text of an upcoming item. Defaults to `'Upcoming'`. */
    upcoming: string;

    /** Status text of a success item. Defaults to `'Succeeded'`. */
    success: string;

    /** Status text of an error item. Defaults to `'Failed'`. */
    error: string;
}

/** Config definition for the timeline. */
const timelineConfig = defineConfig<TimelineConfig>('TimelineConfig', {
    orientation: 'vertical',
    align: 'start'
});

/** Label definition for the timeline. */
const timelineLabels = defineConfig<TimelineLabels>('TimelineLabels', {
    completed: 'Completed',
    upcoming: 'Upcoming',
    success: 'Succeeded',
    error: 'Failed'
});

/** Provides the default options for the timeline. Nested providers merge with their parents. */
export const provideTimelineConfig = timelineConfig.provide;

/** Provides the timeline labels. Nested providers merge with their parents. */
export const provideTimelineLabels = timelineLabels.provide;

/**
 * Injects the current timeline config.
 * @docs-private
 */
export const injectTimelineConfig = timelineConfig.inject;

/**
 * Injects the current timeline labels.
 * @docs-private
 */
export const injectTimelineLabels = timelineLabels.inject;
