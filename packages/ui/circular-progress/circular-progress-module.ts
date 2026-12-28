import { NgModule } from '@angular/core';
import { CircularProgress } from './circular-progress';
import { CircularProgressTrack } from './circular-progress-slots';

@NgModule({
    imports: [CircularProgress, CircularProgressTrack],
    exports: [CircularProgress, CircularProgressTrack]
})
export class CircularProgressModule {}
