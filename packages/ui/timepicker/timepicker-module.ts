import { NgModule } from '@angular/core';
import { Timepicker } from './timepicker';
import { TimepickerInput } from './timepicker-input';
import { TimepickerToggle } from './timepicker-toggle';

/** Module that provides the timepicker. */
@NgModule({
    imports: [Timepicker, TimepickerInput, TimepickerToggle],
    exports: [Timepicker, TimepickerInput, TimepickerToggle]
})
export class TimepickerModule {}
