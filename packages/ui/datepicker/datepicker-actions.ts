import {
    ChangeDetectionStrategy,
    Component,
    Directive,
    inject,
    ViewEncapsulation
} from '@angular/core';
import { DURUSU_DATEPICKER_ACTIONS_HOST } from './datepicker-host';

/** Component that puts Apply and Cancel buttons under the calendar, so a pick waits for Apply. */
@Component({
    selector: 'durusu-datepicker-actions',
    exportAs: 'durusuDatepickerActions',
    template: '<ng-content />',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: { class: 'duc-datepicker-actions' }
})
export class DatepickerActions {}

/** Directive that writes what is picked in the panel, and closes it. */
@Directive({
    selector: '[datepickerApply]',
    exportAs: 'datepickerApply',
    host: { '(click)': '_host._apply()' }
})
export class DatepickerApply {
    protected readonly _host = inject(DURUSU_DATEPICKER_ACTIONS_HOST);
}

/** Directive that leaves the value as it was, and closes the panel. */
@Directive({
    selector: '[datepickerCancel]',
    exportAs: 'datepickerCancel',
    host: { '(click)': '_host.close()' }
})
export class DatepickerCancel {
    protected readonly _host = inject(DURUSU_DATEPICKER_ACTIONS_HOST);
}
