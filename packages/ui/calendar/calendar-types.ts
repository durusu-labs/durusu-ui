import { PlainDate } from '@durusu/base/datetime';
import { Calendar } from './calendar';

/** Possible views of a calendar: days, months or years. */
export type CalendarView = 'days' | 'months' | 'years';

/** Possible selection modes: one day, a range, or several days. */
export type CalendarSelectionMode = 'single' | 'range' | 'multiple';

/** Possible lengths of weekday names: "M", "Mon" or "Monday". */
export type CalendarWeekdayFormat = 'narrow' | 'short' | 'long';

/** Range of days, both ends included. The end is `null` while it is being picked. */
export interface DateRange {
    /** First day of the range. */
    readonly start: PlainDate | null;
    /** Last day of the range, or `null` while it is being picked. */
    readonly end: PlainDate | null;
}

/** Possible values of a calendar, by selection mode, or `null` when nothing is picked. */
export type CalendarValue = PlainDate | DateRange | readonly PlainDate[] | null;

/** Whether a value is a date range. */
export function isDateRange(value: unknown): value is DateRange {
    return typeof value === 'object' && value !== null && !Array.isArray(value) && 'start' in value;
}

/** Function that decides which days can be picked. Refused days stay reachable by keyboard. */
export type CalendarDateFilter = (date: PlainDate) => boolean;

/** Function that returns custom classes for a day in the days view. */
export type CalendarDateClass = (date: PlainDate) => string | readonly string[] | null | undefined;

/** Function that returns what a day's own content says, read after the day's name. */
export type CalendarDateDescription = (date: PlainDate) => string | null | undefined;

/** Context of the `calendarDay` template. */
export interface CalendarDayContext {
    /** Day the cell shows. */
    readonly $implicit: PlainDate;
    /** Day of the month, in the locale's digits. */
    readonly label: string;
    /** Whether the day is today. */
    readonly today: boolean;
    /** Whether the day is picked, or is an end of the range. */
    readonly selected: boolean;
    /** Whether the day is between the ends of the range. */
    readonly inRange: boolean;
    /** Whether the day cannot be picked. */
    readonly disabled: boolean;
    /** Whether the day belongs to a neighbouring month. */
    readonly outside: boolean;
}

/** Event emitted when the user picks a day. */
export interface CalendarChange {
    /** Calendar the pick was made in. */
    readonly source: Calendar;
    /** Value of the calendar after the pick. */
    readonly value: CalendarValue;
}

/**
 * Whether a value is what a selection mode holds: a day, a range or several days.
 * @docs-private
 */
export function fitsSelection(value: CalendarValue, selection: CalendarSelectionMode): boolean {
    if (value === null) return true;
    if (selection === 'range') return isDateRange(value);
    if (selection === 'multiple') return Array.isArray(value);
    return typeof value === 'string';
}

/**
 * Day cell as the template draws it.
 * @docs-private
 */
export interface CalendarCell {
    /** Day of the cell; unique on the page. */
    readonly date: PlainDate;
    /** Day of the month, as shown. */
    readonly label: string;
    /** Accessible name of the day, with its notes. */
    readonly ariaLabel: string;
    /** Whether the day can be picked. */
    readonly enabled: boolean;
    /** Whether the cell is the tab stop. */
    readonly active: boolean;
    /** Whether the day is today. */
    readonly today: boolean;
    /** Whether the day is picked, or is a range end. */
    readonly selected: boolean;
    /** Whether the cell is blank: a day of another month shown, or past the first or last year. */
    readonly hidden: boolean;
    /** Classes of the cell, from its state and `dateClass`. */
    readonly classes: string;
    /** Classes of the cell's column, which draws the range band. */
    readonly band: string;
    /** Context of the day's template. */
    readonly context: CalendarDayContext;
}

/**
 * Month grid as the template draws it.
 * @docs-private
 */
export interface CalendarGrid {
    /** First day of the month. */
    readonly id: PlainDate;
    /** Name of the month, shown when several months are. */
    readonly label: string;
    /** ID of the element that names the grid. */
    readonly labelId: string;
    /** Column of today's weekday when the month holds today, or -1. */
    readonly todayColumn: number;
    /** Weeks of the grid. */
    readonly rows: readonly (readonly CalendarCell[])[];
}

/**
 * Month of the months grid, or year of the years grid.
 * @docs-private
 */
export interface CalendarChoice {
    /** First day of the month or year. */
    readonly date: PlainDate;
    /** Name of the month or year. */
    readonly label: string;
    /** Whether the choice is the tab stop. */
    readonly active: boolean;
    /** Whether the choice is this month or this year. */
    readonly current: boolean;
    /** Whether a picked day is in the month or year. */
    readonly selected: boolean;
    /** Whether the choice is outside `min` and `max`. */
    readonly disabled: boolean;
    /** Whether the cell is blank, a year past the first or last one. */
    readonly hidden: boolean;
}

/**
 * Weekday column header: short name and full accessible name.
 * @docs-private
 */
export interface CalendarWeekday {
    readonly label: string;
    readonly long: string;
}
