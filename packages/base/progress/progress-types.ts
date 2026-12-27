/** Possible modes of a progress indicator: filling to a value, or showing work of unknown length. */
export type ProgressMode = 'determinate' | 'indeterminate';

/** Event emitted by `animationEnd` when a determinate indicator settles on a value. */
export interface ProgressAnimationEnd {
    /** Value the indicator settled on, from 0 to 100. */
    value: number;
}

/** What every progress package's config holds. */
export interface ProgressDefaults {
    /** Function that returns a determinate indicator's value text. Unset, the percentage is spoken. */
    valueText: ((value: number) => string) | undefined;
}

/** The part of a progress indicator that moves to a value, and the property it moves on. */
export interface ProgressIndicator {
    /** Class of the part. */
    className: string;

    /** CSS property the part's transition runs on. */
    property: string;
}
