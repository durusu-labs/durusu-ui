import { NgModule } from '@angular/core';
import { MeterItem, MeterItemIcon } from '@durusu/ui/meter-group';
import { CircularMeterGroup } from './circular-meter-group';
import { CircularMeterGroupIcon } from './circular-meter-group-slots';

/** Module that provides the circular meter group. */
@NgModule({
    imports: [CircularMeterGroup, CircularMeterGroupIcon, MeterItem, MeterItemIcon],
    exports: [CircularMeterGroup, CircularMeterGroupIcon, MeterItem, MeterItemIcon]
})
export class CircularMeterGroupModule {}
