import { inject, Service, TemplateRef, Type } from '@angular/core';
import { normalizeClasses } from '@durusu/base/utils';
import { DIALOG_MESSAGE_WIDTH, DialogContext, DialogRef, DialogService } from '@durusu/ui/dialog';
import {
    AlertDialogAlertOptions,
    AlertDialogConfirmOptions,
    AlertDialogOptions
} from './alert-dialog-config';
import { AlertDialogMessage, AlertDialogMessageData } from './alert-dialog-message';

/**
 * Service that stops the page to ask one question, and resolves with the answer.
 * An alert dialog is closed by its buttons or by Escape, which cancels.
 * A click outside it is refused.
 */
@Service()
export class AlertDialogService {
    private readonly _dialogs = inject(DialogService);

    /** Asks a yes-or-no question, and resolves `true` to go ahead or `false` otherwise. */
    async confirm(options: AlertDialogConfirmOptions): Promise<boolean> {
        return (await this._message({ ...options, type: 'confirm' }).closed) === true;
    }

    /** Says something that must be acknowledged, and resolves once its button is pressed. */
    async alert(options: AlertDialogAlertOptions): Promise<void> {
        await this._message({ ...options, type: 'alert' }).closed;
    }

    /**
     * Opens an alert dialog with content of your own,
     * a component or a template built from the `alertDialog*` parts, and returns its ref.
     */
    open<Result = boolean, Data = unknown>(
        content: Type<unknown> | TemplateRef<DialogContext<Data, Result>>,
        options: AlertDialogOptions<Data> = {}
    ): DialogRef<Result> {
        return this._dialogs.open<Result, Data>(content, {
            width: DIALOG_MESSAGE_WIDTH,
            ...options,
            panelClass: ['duc-alert-dialog-pane', ...normalizeClasses(options.panelClass)],
            // What makes a dialog an alert dialog: it interrupts, and is answered on purpose.
            role: 'alertdialog',
            modal: true,
            closeOnBackdropClick: false,
            showCloseButton: false,
            draggable: false,
            fullscreen: false
        });
    }

    /** Opens the content of `confirm()` and `alert()`. */
    private _message(data: AlertDialogMessageData): DialogRef<boolean> {
        // The message's own fields are its data, and the rest open the alert dialog.
        return this.open<boolean, AlertDialogMessageData>(AlertDialogMessage, {
            ...data,
            data
        });
    }
}
