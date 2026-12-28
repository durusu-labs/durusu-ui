import { NgModule } from '@angular/core';
import { CircularMeter } from './circular-meter';
import { CircularMeterTrack } from './circular-meter-slots';

/** Module that provides the circular meter. */
@NgModule({
    imports: [CircularMeter, CircularMeterTrack],
    exports: [CircularMeter, CircularMeterTrack]
})
export class CircularMeterModule {}
