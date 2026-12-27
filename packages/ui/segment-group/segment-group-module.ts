import { NgModule } from '@angular/core';
import { Segment } from './segment';
import { SegmentGroup } from './segment-group';

@NgModule({
    imports: [SegmentGroup, Segment],
    exports: [SegmentGroup, Segment]
})
export class SegmentGroupModule {}
