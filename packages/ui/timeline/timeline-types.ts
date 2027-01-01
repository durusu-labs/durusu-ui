import { oneOfAttribute } from '@durusu/base/utils';

/** Side of the line that the content sits on. */
export type TimelineAlign = 'start' | 'end' | 'alternate';

/** Status of a timeline item. */
export type TimelineStatus = 'completed' | 'current' | 'upcoming' | 'success' | 'error';

/** The sides, for `timelineAlignAttribute`. */
const ALIGNMENTS: Readonly<Record<TimelineAlign, true>> = {
    start: true,
    end: true,
    alternate: true
};

/** The statuses, for `timelineStatusAttribute`. */
const STATUSES: Readonly<Record<TimelineStatus, true>> = {
    completed: true,
    current: true,
    upcoming: true,
    success: true,
    error: true
};

/**
 * Transforms an input value to a `TimelineAlign`, or to `undefined`.
 * @docs-private
 */
export function timelineAlignAttribute(
    value: TimelineAlign | null | undefined
): TimelineAlign | undefined {
    return oneOfAttribute(ALIGNMENTS, value, 'align');
}

/**
 * Transforms an input value to a `TimelineStatus`, or to `undefined`.
 * @docs-private
 */
export function timelineStatusAttribute(
    value: TimelineStatus | null | undefined
): TimelineStatus | undefined {
    return oneOfAttribute(STATUSES, value, 'status');
}
