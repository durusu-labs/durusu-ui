/** Possible keys of a slider's thumbs. */
export type SliderThumbKey = 'single' | 'start' | 'end';

/** Value of a range slider. */
export type SliderRange = readonly [start: number, end: number];

/** Value of a slider. */
export type SliderValue = number | SliderRange;

/** Function that formats a value for its label and for assistive technology. */
export type SliderValueFormatter = (value: number) => string;

/** Stop on the track, optionally labelled. A thumb on it is read by its label. */
export interface SliderMark {
    readonly value: number;
    readonly label?: string;
}
