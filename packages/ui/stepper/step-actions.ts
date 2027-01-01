import { ChangeDetectionStrategy, Component, ViewEncapsulation } from '@angular/core';

/** Row of Back and Next buttons at the end of a step's panel. */
@Component({
    selector: 'durusu-step-actions',
    template: '<ng-content />',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: { class: 'duc-stepper__actions' }
})
export class StepActions {}
