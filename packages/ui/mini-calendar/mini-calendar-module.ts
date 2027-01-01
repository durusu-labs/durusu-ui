import { NgModule } from '@angular/core';
import { MiniCalendar } from './mini-calendar';

/** Module that provides the mini calendar. */
@NgModule({
    imports: [MiniCalendar],
    exports: [MiniCalendar]
})
export class MiniCalendarModule {}
