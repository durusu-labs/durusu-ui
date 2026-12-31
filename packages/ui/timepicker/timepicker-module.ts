import { NgModule } from '@angular/core';
import { Timepicker } from './timepicker';
import { TimepickerInput } from './timepicker-input';
import { TimepickerToggle } from './timepicker-toggle';

const PARTS = [Timepicker, TimepickerInput, TimepickerToggle];

/** Module that provides the timepicker. */
@NgModule({ imports: PARTS, exports: PARTS })
export class TimepickerModule {}
