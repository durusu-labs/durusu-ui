import { NgModule } from '@angular/core';
import { MeterItem, MeterItemIcon } from '@durusu/ui/meter-group';
import { CircularMeterGroup } from './circular-meter-group';

/** Parts of the circular meter group. */
const CIRCULAR_METER_GROUP_PARTS = [CircularMeterGroup, MeterItem, MeterItemIcon];

/** Module that provides the circular meter group. */
@NgModule({ imports: CIRCULAR_METER_GROUP_PARTS, exports: CIRCULAR_METER_GROUP_PARTS })
export class CircularMeterGroupModule {}
