import { NgModule } from '@angular/core';
import { MeterItem, MeterItemIcon } from '@durusu/ui/meter-group';
import { CircularMeterGroup } from './circular-meter-group';

/** Module that provides the circular meter group. */
@NgModule({
    imports: [CircularMeterGroup, MeterItem, MeterItemIcon],
    exports: [CircularMeterGroup, MeterItem, MeterItemIcon]
})
export class CircularMeterGroupModule {}
