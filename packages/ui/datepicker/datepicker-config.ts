import { defineConfig } from '@durusu/base/config';
import { PickerAlign, PickerPosition, TimeClock } from '@durusu/base/datetime';
import { ShowErrors } from '@durusu/base/forms';

/** Possible presentations of a datepicker's panel. `auto` is a dialog on small screens. */
export type DatepickerPresentation = 'dropdown' | 'dialog' | 'auto';

/** Possible sides of the field a dropdown opens on. It flips when there is no room. */
export type DatepickerPosition = PickerPosition;

/** Possible edges of the field a dropdown lines up with. They follow the text direction. */
export type DatepickerAlign = PickerAlign;

/** Object that can be used to configure the default options for the datepicker. */
export interface DatepickerConfig {
    /** Whether a complete pick closes the panel. Defaults to `true`. */
    closeOnSelect: boolean;
    /** Whether focus returns to the input when the panel closes. Defaults to `true`. */
    restoreFocus: boolean;
    /** Presentation of the panel. Defaults to `'auto'`. */
    presentation: DatepickerPresentation;
    /** Media query under which `auto` shows a dialog. Defaults to under 37.5em wide or 30em high. */
    dialogMedia: string;
    /** Classes on the overlay pane of every picker, for scoped theming. Defaults to none. */
    panelClass: string | readonly string[];
    /** Side of the field a dropdown opens on. Defaults to `'bottom'`. */
    position: DatepickerPosition;
    /** Edge of the field a dropdown lines up with. Defaults to `'end'`, the toggle's. */
    align: DatepickerAlign;
    /** `Intl.DateTimeFormat` options inputs write days with when they have no `dateFormat`. */
    inputFormat: Intl.DateTimeFormatOptions;
    /** Clock of a date-time's times: the locale's, or 12 or 24 hours. Defaults to `'auto'`. */
    clock: TimeClock;
    /** Whether a date-time carries seconds. Defaults to `false`. */
    showSeconds: boolean;
    /** Interval between a date-time's times: minutes, or `'15m'`, `'1h'`. Defaults to `30`. */
    timeInterval: number | string;
    /** When an invalid range input shows its errors. Defaults to the forms config's. */
    showErrors: ShowErrors | undefined;
}

/** Text used by the datepicker, provided separately for localization. */
export interface DatepickerLabels {
    /** Name of the toggle button. */
    toggle: string;
    /** Name of the panel, a dialog, for one date. */
    panel: string;
    /** Name of the panel for a range. */
    rangePanel: string;
    /** Name of the panel for several dates. */
    multiplePanel: string;
    /** Name of the panel for a date and a time. */
    dateTimePanel: string;
    /** Name of a range input's start. */
    startDate: string;
    /** Name of a range input's end. */
    endDate: string;
    /** Name of the presets' group. */
    presets: string;
    /** Function that words the "+n more" count of a field holding several dates. */
    more: (count: number) => string;
    /** Name of the list of times in a date-time panel. */
    times: string;
}

/** Config definition for the datepicker. */
const datepickerConfig = defineConfig<DatepickerConfig>('DatepickerConfig', {
    closeOnSelect: true,
    restoreFocus: true,
    presentation: 'auto',
    dialogMedia: '(max-width: 37.49em), (max-height: 29.99em)',
    panelClass: [],
    position: 'bottom',
    align: 'end',
    inputFormat: { year: 'numeric', month: 'numeric', day: 'numeric' },
    clock: 'auto',
    showSeconds: false,
    timeInterval: 30,
    showErrors: undefined
});

/** Label definition for the datepicker. */
const datepickerLabels = defineConfig<DatepickerLabels>('DatepickerLabels', {
    toggle: 'Open calendar',
    panel: 'Choose a date',
    rangePanel: 'Choose a date range',
    multiplePanel: 'Choose dates',
    dateTimePanel: 'Choose a date and time',
    startDate: 'Start date',
    endDate: 'End date',
    presets: 'Presets',
    more: count => `+${String(count)} more`,
    times: 'Times'
});

/** Provides the default options for the datepicker. Nested providers merge with their parents. */
export const provideDatepickerConfig = datepickerConfig.provide;

/** Provides the datepicker's labels. Nested providers merge with their parents. */
export const provideDatepickerLabels = datepickerLabels.provide;

/**
 * Injects the current datepicker config.
 * @docs-private
 */
export const injectDatepickerConfig = datepickerConfig.inject;

/**
 * Injects the current datepicker labels.
 * @docs-private
 */
export const injectDatepickerLabels = datepickerLabels.inject;
