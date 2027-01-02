import { NgModule } from '@angular/core';
import { CircularMeter } from './circular-meter';
import { CircularMeterIcon, CircularMeterTrack } from './circular-meter-slots';

/** Module that provides the circular meter. */
@NgModule({
    imports: [CircularMeter, CircularMeterIcon, CircularMeterTrack],
    exports: [CircularMeter, CircularMeterIcon, CircularMeterTrack]
})
export class CircularMeterModule {}
