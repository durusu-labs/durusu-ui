import { InjectionToken } from '@angular/core';
import { Segment } from './segment';
import { SegmentGroup } from './segment-group';

/** Change event emitted when the user chooses a segment. */
export interface SegmentChange<T = unknown> {
    /** Segment that the user chose. */
    readonly source: Segment;
    /** Value of the segment, now the group's. */
    readonly value: T;
}

/**
 * Function that returns whether two values are the same choice.
 * Its parameters are `any` so a function typed to your values fits.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type SegmentCompareFn = (first: any, second: any) => boolean;

/** Injection token through which a segment reaches its group. */
export const DURUSU_SEGMENT_GROUP = new InjectionToken<SegmentGroup>('SegmentGroup');
