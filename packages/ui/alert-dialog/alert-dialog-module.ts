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

/** Module that provides the alert dialog, its trigger and its content parts. */
@NgModule({
    imports: [
        AlertDialog,
        AlertDialogTrigger,
        AlertDialogTitle,
        AlertDialogDescription,
        AlertDialogActions,
        AlertDialogCancel,
        AlertDialogAction,
        AlertDialogInitialFocus
    ],
    exports: [
        AlertDialog,
        AlertDialogTrigger,
        AlertDialogTitle,
        AlertDialogDescription,
        AlertDialogActions,
        AlertDialogCancel,
        AlertDialogAction,
        AlertDialogInitialFocus
    ]
})
export class AlertDialogModule {}
