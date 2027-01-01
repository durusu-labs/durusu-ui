import {
    ChangeDetectionStrategy,
    Component,
    computed,
    input,
    ViewEncapsulation
} from '@angular/core';
import { Orientation, classMap, orientationAttribute } from '@durusu/ui/common';
import { injectTimelineConfig } from './timeline-config';
import { TimelineAlign, timelineAlignAttribute } from './timeline-types';

/** Events in order along a line. */
@Component({
    selector: 'durusu-timeline',
    exportAs: 'durusuTimeline',
    template: '<ng-content />',
    styleUrl: './timeline.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        role: 'list',
        '[class]': '_hostClasses()',
        // `align` is also a legacy HTML attribute.
        '[attr.align]': 'null'
    }
})
export class Timeline {
    private readonly _config = injectTimelineConfig();

    /** Orientation of the timeline. Defaults to the config's. */
    readonly orientation = input<Orientation | undefined, Orientation | null | undefined>(
        undefined,
        { transform: orientationAttribute }
    );

    /** Side of the line that the content sits on. Defaults to the config's. */
    readonly align = input<TimelineAlign | undefined, TimelineAlign | null | undefined>(undefined, {
        transform: timelineAlignAttribute
    });

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-timeline',
            modifiers: [
                this.orientation() ?? this._config.orientation,
                `align-${this.align() ?? this._config.align}`
            ]
        })
    );
}
