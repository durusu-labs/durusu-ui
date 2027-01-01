import { ChangeDetectionStrategy, Component, ViewEncapsulation } from '@angular/core';

/** Row of actions at the end of an item's content. */
@Component({
    selector: 'durusu-accordion-actions',
    template: '<ng-content />',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: { class: 'duc-accordion-item__actions' }
})
export class AccordionActions {}
