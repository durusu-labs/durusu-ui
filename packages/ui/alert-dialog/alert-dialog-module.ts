import { NgModule } from '@angular/core';
import { AlertDialog } from './alert-dialog';
import {
    AlertDialogAction,
    AlertDialogActions,
    AlertDialogCancel,
    AlertDialogDescription,
    AlertDialogInitialFocus,
    AlertDialogTitle
} from './alert-dialog-slots';
import { AlertDialogTrigger } from './alert-dialog-trigger';

/** The alert dialog, its trigger and its content parts, as one import. */
const ALERT_DIALOG_DECLARATIONS = [
    AlertDialog,
    AlertDialogTrigger,
    AlertDialogTitle,
    AlertDialogDescription,
    AlertDialogActions,
    AlertDialogCancel,
    AlertDialogAction,
    AlertDialogInitialFocus
];

/** Module that provides the alert dialog, its trigger and its content parts. */
@NgModule({
    imports: ALERT_DIALOG_DECLARATIONS,
    exports: ALERT_DIALOG_DECLARATIONS
})
export class AlertDialogModule {}
