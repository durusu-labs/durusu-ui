import { defineConfig } from '@durusu/base/config';
import { CalendarSelectionMode, CalendarView, CalendarWeekdayFormat } from './calendar-types';

/** Object that can be used to configure the default options for the calendar. */
export interface CalendarConfig {
    /** Selection mode: one day, a range or several days. */
    selectionMode: CalendarSelectionMode;
    /** Number of months shown, one to three. `null` shows two for a range and one otherwise. */
    months: number | null;
    /** View the calendar opens on. */
    startView: CalendarView;
    /** First day of the week, 0 for Sunday to 6 for Saturday. `null` follows the locale. */
    firstDayOfWeek: number | null;
    /** Length of the weekday names. */
    weekdayFormat: CalendarWeekdayFormat;
    /** `Intl.DateTimeFormat` options for the title's month. */
    titleFormat: Intl.DateTimeFormatOptions;
    /** `Intl.DateTimeFormat` options for a day's accessible name. */
    dayLabelFormat: Intl.DateTimeFormatOptions;
}

/** Text used by the calendar, provided separately for localization. */
export interface CalendarLabels {
    /** Accessible name of the previous month button. */
    previousMonth: string;
    /** Accessible name of the next month button. */
    nextMonth: string;
    /** Accessible name of the previous year button. */
    previousYear: string;
    /** Accessible name of the next year button. */
    nextYear: string;
    /** Accessible name of the previous button in the years view. */
    previousYears: string;
    /** Accessible name of the next button in the years view. */
    nextYears: string;
    /** Accessible name of the title button in the days view. */
    chooseMonth: (period: string) => string;
    /** Accessible name of the title button in the months view. */
    chooseYear: (year: string) => string;
    /** Accessible name of the title button in the years view. */
    backToDays: string;
    /** Accessible name of the months grid. */
    months: (year: string) => string;
    /** Accessible name of the years grid. */
    years: string;
    /** Note read after a day with events. */
    hasEvents: string;
    /** Note read after the range's start day. */
    rangeStart: string;
    /** Note read after the range's end day. */
    rangeEnd: string;
    /** Returns the title of several months shown side by side. */
    monthSpan: (first: string, last: string) => string;
    /** Returns the title of the years view: the first and last years shown. */
    yearSpan: (first: string, last: string) => string;
}

/** Config definition for the calendar. */
const calendarConfig = defineConfig<CalendarConfig>('CalendarConfig', {
    selectionMode: 'single',
    months: null,
    startView: 'days',
    firstDayOfWeek: null,
    weekdayFormat: 'narrow',
    titleFormat: { year: 'numeric', month: 'long' },
    dayLabelFormat: { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }
});

/** Label definition for the calendar. */
const calendarLabels = defineConfig<CalendarLabels>('CalendarLabels', {
    previousMonth: 'Previous month',
    nextMonth: 'Next month',
    previousYear: 'Previous year',
    nextYear: 'Next year',
    previousYears: 'Previous years',
    nextYears: 'Next years',
    chooseMonth: period => `${period}, choose a month`,
    chooseYear: year => `${year}, choose a year`,
    backToDays: 'Back to the days',
    months: year => `Months of ${year}`,
    years: 'Years',
    hasEvents: 'has events',
    rangeStart: 'start of range',
    rangeEnd: 'end of range',
    monthSpan: (first, last) => `${first} – ${last}`,
    yearSpan: (first, last) => `${first} – ${last}`
});

/** Provides the default options for the calendar. Nested providers merge with their parents. */
export const provideCalendarConfig = calendarConfig.provide;

/** Provides the calendar's labels. Nested providers merge with their parents. */
export const provideCalendarLabels = calendarLabels.provide;

/**
 * Injects the current calendar config.
 * @docs-private
 */
export const injectCalendarConfig = calendarConfig.inject;

/**
 * Injects the current calendar labels.
 * @docs-private
 */
export const injectCalendarLabels = calendarLabels.inject;
