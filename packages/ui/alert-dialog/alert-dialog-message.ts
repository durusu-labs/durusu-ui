import { ChangeDetectionStrategy, Component, ViewEncapsulation } from '@angular/core';
import { Button } from '@durusu/ui/button';
import { injectDialogData } from '@durusu/ui/dialog';
import {
    AlertDialogAlertOptions,
    AlertDialogConfirmOptions,
    injectAlertDialogLabels
} from './alert-dialog-config';
import {
    AlertDialogAction,
    AlertDialogActions,
    AlertDialogCancel,
    AlertDialogDescription,
    AlertDialogInitialFocus,
    AlertDialogTitle
} from './alert-dialog-slots';

/**
 * What the message renders, by type.
 * @docs-private
 */
export type AlertDialogMessageData =
    | ({ readonly type: 'alert' } & AlertDialogAlertOptions)
    | ({ readonly type: 'confirm' } & AlertDialogConfirmOptions);

/**
 * Content that `confirm()` and `alert()` open.
 * @docs-private
 */
@Component({
    selector: 'durusu-alert-dialog-message',
    imports: [
        AlertDialogAction,
        AlertDialogActions,
        AlertDialogCancel,
        AlertDialogDescription,
        AlertDialogInitialFocus,
        AlertDialogTitle,
        Button
    ],
    template: `
        <h2 alertDialogTitle>{{ data.title }}</h2>
        @if (data.message) {
            <p alertDialogDescription>{{ data.message }}</p>
        }
        <div alertDialogActions>
            @if (data.type === 'alert') {
                <button
                    durusuButton="filled"
                    type="button"
                    alertDialogAction
                    alertDialogInitialFocus
                >
                    {{ data.okLabel ?? _labels.ok }}
                </button>
            } @else if (data.destructive) {
                <!-- Focus starts on Cancel, so that a stray Enter keeps what is there. -->
                <button durusuButton="text" type="button" alertDialogCancel>
                    {{ data.cancelLabel ?? _labels.cancel }}
                </button>
                <button durusuButton="filled" color="danger" type="button" alertDialogAction>
                    {{ data.confirmLabel }}
                </button>
            } @else {
                <button durusuButton="text" type="button" alertDialogCancel>
                    {{ data.cancelLabel ?? _labels.cancel }}
                </button>
                <button
                    durusuButton="filled"
                    type="button"
                    alertDialogAction
                    alertDialogInitialFocus
                >
                    {{ data.confirmLabel }}
                </button>
            }
        </div>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        class: 'duc-alert-dialog-message'
    }
})
export class AlertDialogMessage {
    /** What the alert dialog shows. */
    protected readonly data = injectDialogData<AlertDialogMessageData>();

    /** The labels, for the words the options leave out. */
    protected readonly _labels = injectAlertDialogLabels();
}
