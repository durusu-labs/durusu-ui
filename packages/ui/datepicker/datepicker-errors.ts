import { CalendarSelectionMode } from '@durusu/ui/calendar';

/**
 * Warning for a preset value that doesn't fit the picker, which is left out.
 * @docs-private
 */
export function presetShapeWarning(label: string, selection: CalendarSelectionMode): string {
    return `durusu-datepicker: the preset "${label}" is no ${selection} value, so it is left out.`;
}
