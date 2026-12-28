import { NgModule } from '@angular/core';
import { ProgressBar } from './progress-bar';
import { ProgressBarTrack } from './progress-bar-slots';

@NgModule({
    imports: [ProgressBar, ProgressBarTrack],
    exports: [ProgressBar, ProgressBarTrack]
})
export class ProgressBarModule {}
