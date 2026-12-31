import { PlainDate } from '@durusu/base/datetime';
import { MiniCalendar } from './mini-calendar';

/** Event emitted when the user picks a day. */
export interface MiniCalendarChange {
    /** Mini calendar the pick was made in. */
    readonly source: MiniCalendar;
    /** Day picked. */
    readonly value: PlainDate;
}

/**
 * Day as the template draws it.
 * @docs-private
 */
export interface MiniCalendarCell {
    /** Day of the cell. */
    readonly date: PlainDate;
    /** Day of the month, as shown. */
    readonly label: string;
    /** Short name of the day's month. */
    readonly month: string;
    /** Accessible name of the day. */
    readonly ariaLabel: string;
    /** Whether the day can be picked. */
    readonly enabled: boolean;
    /** Whether the cell is the tab stop. */
    readonly active: boolean;
    /** Whether the day is today. */
    readonly today: boolean;
    /** Whether the day is picked. */
    readonly selected: boolean;
    /** Whether the cell is blank, a day past the first or last year. */
    readonly hidden: boolean;
    /** Classes of the cell, from its state. */
    readonly classes: Record<string, boolean>;
}
