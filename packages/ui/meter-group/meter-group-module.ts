import { NgModule } from '@angular/core';
import { MeterGroup } from './meter-group';
import { MeterItem, MeterItemIcon } from './meter-item';

/** The meter group, its items and their icons, for an NgModule or a standalone `imports`. */
const METER_GROUP_PARTS = [MeterGroup, MeterItem, MeterItemIcon];

/** Module that provides the meter group, its items and their icons. */
@NgModule({ imports: METER_GROUP_PARTS, exports: METER_GROUP_PARTS })
export class MeterGroupModule {}
