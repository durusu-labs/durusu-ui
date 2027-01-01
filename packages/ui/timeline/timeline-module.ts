import { NgModule } from '@angular/core';
import { Timeline } from './timeline';
import {
    TimelineConnector,
    TimelineMarker,
    TimelineOpposite,
    TimelineTitle
} from './timeline-slots';
import { TimelineItem } from './timeline-item';

/** Module that provides the timeline. */
@NgModule({
    imports: [
        Timeline,
        TimelineItem,
        TimelineTitle,
        TimelineOpposite,
        TimelineMarker,
        TimelineConnector
    ],
    exports: [
        Timeline,
        TimelineItem,
        TimelineTitle,
        TimelineOpposite,
        TimelineMarker,
        TimelineConnector
    ]
})
export class TimelineModule {}
