import { NgModule } from '@angular/core';
import { Meter } from './meter';
import { MeterTrack } from './meter-slots';

/** Module that provides the meter. */
@NgModule({
    imports: [Meter, MeterTrack],
    exports: [Meter, MeterTrack]
})
export class MeterModule {}
