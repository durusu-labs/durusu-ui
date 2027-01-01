import { NgModule } from '@angular/core';
import { MeterGroup } from './meter-group';
import { MeterItem, MeterItemIcon } from './meter-item';

/** Module that provides the meter group, its items and their icons. */
@NgModule({
    imports: [MeterGroup, MeterItem, MeterItemIcon],
    exports: [MeterGroup, MeterItem, MeterItemIcon]
})
export class MeterGroupModule {}
