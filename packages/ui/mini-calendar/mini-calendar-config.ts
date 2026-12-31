import { defineConfig } from '@durusu/base/config';

/** Object that can be used to configure the default options for the mini calendar. */
export interface MiniCalendarConfig {
    /** First day of the week, 0 for Sunday to 6 for Saturday. `null` follows the locale. */
    firstDayOfWeek: number | null;
    /** `Intl.DateTimeFormat` options for the month over a day's number. */
    monthFormat: Intl.DateTimeFormatOptions;
    /** `Intl.DateTimeFormat` options for a day's accessible name. */
    dayLabelFormat: Intl.DateTimeFormatOptions;
    /** `Intl.DateTimeFormat` options for the ends of the week, in its accessible name. */
    weekLabelFormat: Intl.DateTimeFormatOptions;
}

/** Text used by the mini calendar, provided separately for localization. */
export interface MiniCalendarLabels {
    /** Accessible name of the previous week button. */
    previousWeek: string;
    /** Accessible name of the next week button. */
    nextWeek: string;
    /** Returns the accessible name of the week shown, from its first and last days. */
    weekSpan: (first: string, last: string) => string;
}

/** Config definition for the mini calendar. */
const miniCalendarConfig = defineConfig<MiniCalendarConfig>('MiniCalendarConfig', {
    firstDayOfWeek: null,
    monthFormat: { month: 'short' },
    dayLabelFormat: { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' },
    weekLabelFormat: { year: 'numeric', month: 'long', day: 'numeric' }
});

/** Label definition for the mini calendar. */
const miniCalendarLabels = defineConfig<MiniCalendarLabels>('MiniCalendarLabels', {
    previousWeek: 'Previous week',
    nextWeek: 'Next week',
    weekSpan: (first, last) => `${first} – ${last}`
});

/** Provides the default options for the mini calendar. Nested providers merge with their parents. */
export const provideMiniCalendarConfig = miniCalendarConfig.provide;

/** Provides the mini calendar's labels. Nested providers merge with their parents. */
export const provideMiniCalendarLabels = miniCalendarLabels.provide;

/**
 * Injects the current mini calendar config.
 * @docs-private
 */
export const injectMiniCalendarConfig = miniCalendarConfig.inject;

/**
 * Injects the current mini calendar labels.
 * @docs-private
 */
export const injectMiniCalendarLabels = miniCalendarLabels.inject;
