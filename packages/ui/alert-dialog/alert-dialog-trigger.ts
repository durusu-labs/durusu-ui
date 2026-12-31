import { Directive, input, Signal } from '@angular/core';

/**
 * What a trigger reads of a `<durusu-alert-dialog>`.
 * @docs-private
 */
export interface AlertDialogTriggerTarget {
    /** Opens the alert dialog. */
    show(): void;
    /** ID of the open alert dialog's element. */
    readonly _openId: Signal<string | null>;
}

/** Directive that opens an `<durusu-alert-dialog>` on click. */
@Directive({
    selector: '[alertDialogTriggerFor]',
    exportAs: 'alertDialogTrigger',
    host: {
        'aria-haspopup': 'dialog',
        '[attr.aria-expanded]': 'alertDialogTriggerFor()._openId() !== null',
        '[attr.aria-controls]': 'alertDialogTriggerFor()._openId()',
        '(click)': 'alertDialogTriggerFor().show()'
    }
})
export class AlertDialogTrigger {
    /** The alert dialog the trigger opens. */
    readonly alertDialogTriggerFor = input.required<AlertDialogTriggerTarget>();
}
