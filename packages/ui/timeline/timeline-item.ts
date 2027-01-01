import {
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    effect,
    ElementRef,
    inject,
    input,
    isDevMode,
    ViewEncapsulation
} from '@angular/core';
import { devWarning } from '@durusu/base/utils';
import { classMap } from '@durusu/ui/common';
import { injectTimelineLabels } from './timeline-config';
import { TimelineMarker } from './timeline-slots';
import { orphanItemWarning, unprojectedMarkerWarning } from './timeline-errors';
import { TimelineStatus, timelineStatusAttribute } from './timeline-types';

/** An event in a timeline. */
@Component({
    selector: 'durusu-timeline-item',
    exportAs: 'durusuTimelineItem',
    templateUrl: './timeline-item.html',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        role: 'listitem',
        '[class]': '_hostClasses()',
        '[attr.aria-current]': 'status() === "current" ? "step" : null'
    }
})
export class TimelineItem {
    private readonly _labels = injectTimelineLabels();
    private readonly _element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /** Status of the item. Unset for a plain event. */
    readonly status = input<TimelineStatus | undefined, TimelineStatus | null | undefined>(
        undefined,
        { transform: timelineStatusAttribute }
    );

    /** Custom marker. Direct children only. */
    protected readonly _customMarker = contentChild(TimelineMarker, { descendants: false });

    /** Text read out for the status. The current step uses `aria-current` instead. */
    protected readonly _statusLabel = computed(() => {
        const status = this.status();
        return status && status !== 'current' ? this._labels[status] : null;
    });

    /** Whether the marker is an icon disc. */
    private readonly _iconMarker = computed(() => {
        const status = this.status();
        return !!this._customMarker() || status === 'success' || status === 'error';
    });

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-timeline-item',
            modifiers: [
                `status-${this.status() ?? 'none'}`,
                this._iconMarker() && 'icon-marker',
                !!this._customMarker() && 'custom-marker'
            ]
        })
    );

    constructor() {
        if (isDevMode()) {
            effect(() => this._checkPlacement());
        }
    }

    /** Warns of an item outside its timeline, or of a marker that isn't projected. */
    private _checkPlacement(): void {
        const host = this._element;
        if (host.parentElement?.localName !== 'durusu-timeline') {
            devWarning(orphanItemWarning(), host);
        }
        const marker = this._customMarker();
        const slot = marker?._element.closest('.duc-timeline-item__marker');
        if (marker && slot?.closest('durusu-timeline-item') !== host) {
            devWarning(unprojectedMarkerWarning(), host);
        }
    }
}
