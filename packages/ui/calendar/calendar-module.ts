import { NgModule } from '@angular/core';
import { Calendar } from './calendar';
import { CalendarDay } from './calendar-slots';

/** Module that provides the calendar and its day template. */
@NgModule({
    imports: [Calendar, CalendarDay],
    exports: [Calendar, CalendarDay]
})
export class CalendarModule {}
