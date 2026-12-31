import { addPlainDays, DateLocale, todayPlainDate } from '@durusu/base/datetime';
import { CalendarValue, DateRange } from '@durusu/ui/calendar';

/** Choice beside the calendar, picked with one press, such as "Today" or "Last 7 days". */
export interface DatePreset {
    /** Text of the preset's button. */
    readonly label: string;
    /** Value the preset picks, or a function called at each press that returns it. */
    readonly value: CalendarValue | ((locale: DateLocale) => CalendarValue);
}

/** Gets the first and last days of a month of the locale's calendar, some months from a day's. */
function monthAround(locale: DateLocale, day: string, offset: number): DateRange {
    const first = locale.startOfMonth(locale.addMonths(locale.startOfMonth(day), offset));
    return { start: first, end: locale.endOfMonth(first) };
}

/** Common presets. Each takes its label, which defaults to English. */
export const datePresets = {
    /** Today, a day. */
    today: (label = 'Today'): DatePreset => ({ label, value: () => todayPlainDate() }),

    /** Yesterday, a day. */
    yesterday: (label = 'Yesterday'): DatePreset => ({
        label,
        value: () => addPlainDays(todayPlainDate(), -1)
    }),

    /** A day some days from today, or back for a negative number: `inDays(7, 'In a week')`. */
    inDays: (days: number, label: string): DatePreset => ({
        label,
        value: () => addPlainDays(todayPlainDate(), days)
    }),

    /** The last days up to today, today included, a range. */
    lastDays: (days: number, label = `Last ${days} days`): DatePreset => ({
        label,
        value: () => {
            const today = todayPlainDate();
            return { start: addPlainDays(today, -(days - 1)), end: today };
        }
    }),

    /** The days from today on, today included, a range. */
    nextDays: (days: number, label = `Next ${days} days`): DatePreset => ({
        label,
        value: () => {
            const today = todayPlainDate();
            return { start: today, end: addPlainDays(today, days - 1) };
        }
    }),

    /** This month of the locale's calendar, its first day to its last, a range. */
    thisMonth: (label = 'This month'): DatePreset => ({
        label,
        value: locale => monthAround(locale, todayPlainDate(), 0)
    }),

    /** Last month of the locale's calendar, a range. */
    lastMonth: (label = 'Last month'): DatePreset => ({
        label,
        value: locale => monthAround(locale, todayPlainDate(), -1)
    }),

    /** This year of the locale's calendar, a range. */
    thisYear: (label = 'This year'): DatePreset => ({
        label,
        value: locale => {
            const months = locale.monthsOfYear(todayPlainDate());
            const start = months[0] ?? todayPlainDate();
            return { start, end: locale.endOfMonth(months[months.length - 1] ?? start) };
        }
    })
};
