import { CalendarSelectionMode } from './calendar-types';

/**
 * Warning for a calendar value that doesn't fit its selection mode.
 * @docs-private
 */
export function calendarValueShapeWarning(selection: CalendarSelectionMode): string {
    const shape =
        selection === 'range'
            ? 'a range, { start, end }'
            : selection === 'multiple'
              ? 'an array of plain dates'
              : "a plain date, such as '2026-11-07'";
    return `durusu-calendar: selectionMode is "${selection}", so bind ${shape}.`;
}
