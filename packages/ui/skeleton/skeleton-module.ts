import { NgModule } from '@angular/core';
import { Skeleton, SkeletonGroup } from './skeleton';

/** Module that provides the skeleton. */
@NgModule({
    imports: [Skeleton, SkeletonGroup],
    exports: [Skeleton, SkeletonGroup]
})
export class SkeletonModule {}
