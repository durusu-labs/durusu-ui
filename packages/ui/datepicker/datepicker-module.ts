import { NgModule } from '@angular/core';
import { CalendarDay } from '@durusu/ui/calendar';
import { DateRangeEnd, DateRangeInput, DateRangeStart } from './date-range-input';
import { Datepicker } from './datepicker';
import { DatepickerActions, DatepickerApply, DatepickerCancel } from './datepicker-actions';
import { DatepickerInput } from './datepicker-input';
import { DatepickerToggle } from './datepicker-toggle';

const PARTS = [
    Datepicker,
    DatepickerInput,
    DatepickerToggle,
    DatepickerActions,
    DatepickerApply,
    DatepickerCancel,
    DateRangeInput,
    DateRangeStart,
    DateRangeEnd,
    CalendarDay
];

/** Module that provides the datepicker, its inputs, toggle and actions, and the day template. */
@NgModule({ imports: PARTS, exports: PARTS })
export class DatepickerModule {}
