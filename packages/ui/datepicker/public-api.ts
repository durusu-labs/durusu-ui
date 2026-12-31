// The picker, its inputs, its toggle and its actions bar.
export { Datepicker } from './datepicker';
export { DatepickerInput, type DatepickerValue } from './datepicker-input';
export { DateRangeEnd, DateRangeInput, DateRangeStart } from './date-range-input';
export { DatepickerToggle } from './datepicker-toggle';
export { DatepickerActions, DatepickerApply, DatepickerCancel } from './datepicker-actions';
export { datePresets, type DatePreset } from './date-presets';
export {
    provideDatepickerConfig,
    provideDatepickerLabels,
    type DatepickerAlign,
    type DatepickerConfig,
    type DatepickerLabels,
    type DatepickerPosition,
    type DatepickerPresentation
} from './datepicker-config';
export type { DatepickerHost } from './datepicker-host';
export { DatepickerModule } from './datepicker-module';

// The calendar's types the picker's own inputs and values speak, so one import serves a picker.
// The calendar itself is `@durusu/ui/calendar`.
export {
    isDateRange,
    type CalendarDateClass,
    type CalendarDateDescription,
    type CalendarDayContext,
    type CalendarDateFilter,
    type CalendarSelectionMode,
    type CalendarValue,
    type CalendarView,
    type DateRange
} from '@durusu/ui/calendar';
