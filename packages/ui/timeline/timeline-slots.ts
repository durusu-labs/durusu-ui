import { Directive, ElementRef, inject } from '@angular/core';

/** Title of a timeline item, which the marker is centred on. */
@Directive({
    selector: '[timelineTitle]',
    host: { class: 'duc-timeline-item__title' }
})
export class TimelineTitle {}

/** Content across the line from the item's content, such as a `<time>`. */
@Directive({
    selector: '[timelineOpposite]',
    host: { class: 'duc-timeline-item__opposite-content' }
})
export class TimelineOpposite {}

/** Custom marker of a timeline item, shown in an icon disc. Hidden from assistive technology. */
@Directive({
    selector: '[timelineMarker]',
    host: { class: 'duc-timeline-item__marker-content' }
})
export class TimelineMarker {
    /** @docs-private */
    readonly _element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
}

/** Label on the line to the next item. Hidden from assistive technology. */
@Directive({
    selector: '[timelineConnector]',
    host: { class: 'duc-timeline-item__connector-label' }
})
export class TimelineConnector {}
