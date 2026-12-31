import { defineConfig } from '@durusu/base/config';
import { PickerAlign, PickerPosition, TimeClock } from '@durusu/base/datetime';

/** Side of the field that the list opens on. */
export type TimepickerPosition = PickerPosition;

/** Edge of the field that the list lines up with. */
export type TimepickerAlign = PickerAlign;

/** Object that can be used to configure the default options for the timepicker. */
export interface TimepickerConfig {
    /** Clock that times are written on. Defaults to `'auto'`. */
    clock: TimeClock;
    /** Interval between listed times, such as `'1h30m'`. Defaults to `30`. */
    interval: number | string;
    /** Whether times include seconds. Defaults to `false`. */
    showSeconds: boolean;
    /** Whether a click in the input opens the list. Defaults to `true`. */
    openOnClick: boolean;
    /** Classes added to the overlay pane. Defaults to none. */
    panelClass: string | readonly string[];
    /** Side of the field that the list opens on. Defaults to `'bottom'`. */
    position: TimepickerPosition;
    /** Edge of the field that the list lines up with. Defaults to `'end'`. */
    align: TimepickerAlign;
}

/** Text used by the timepicker, provided separately for localization. */
export interface TimepickerLabels {
    /** Label of the toggle button. Defaults to `'Open time list'`. */
    toggle: string;
    /** Label of the list, when the field has none. Defaults to `'Times'`. */
    panel: string;
    /** Text shown when no time is available. Defaults to `'No times available'`. */
    empty: string;
}

/** Config definition for the timepicker. */
const timepickerConfig = defineConfig<TimepickerConfig>('TimepickerConfig', {
    clock: 'auto',
    interval: 30,
    showSeconds: false,
    openOnClick: true,
    panelClass: [],
    position: 'bottom',
    align: 'end'
});

/** Label definition for the timepicker. */
const timepickerLabels = defineConfig<TimepickerLabels>('TimepickerLabels', {
    toggle: 'Open time list',
    panel: 'Times',
    empty: 'No times available'
});

/** Provides the default options for the timepicker. Nested providers merge with their parents. */
export const provideTimepickerConfig = timepickerConfig.provide;

/** Provides the timepicker labels. Nested providers merge with their parents. */
export const provideTimepickerLabels = timepickerLabels.provide;

/**
 * Injects the current timepicker config.
 * @docs-private
 */
export const injectTimepickerConfig = timepickerConfig.inject;

/**
 * Injects the current timepicker labels.
 * @docs-private
 */
export const injectTimepickerLabels = timepickerLabels.inject;
