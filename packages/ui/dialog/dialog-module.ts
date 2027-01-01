import { NgModule } from '@angular/core';
import { Dialog } from './dialog';
import {
    DialogActions,
    DialogClose,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogInitialFocus,
    DialogTitle
} from './dialog-content';
import { DialogMaximize } from './dialog-maximize';
import { DialogTrigger } from './dialog-trigger';

/** Module that provides the dialog, its trigger and its content slots. */
@NgModule({
    imports: [
        Dialog,
        DialogTrigger,
        DialogMaximize,
        DialogHeader,
        DialogTitle,
        DialogContent,
        DialogFooter,
        DialogActions,
        DialogClose,
        DialogInitialFocus
    ],
    exports: [
        Dialog,
        DialogTrigger,
        DialogMaximize,
        DialogHeader,
        DialogTitle,
        DialogContent,
        DialogFooter,
        DialogActions,
        DialogClose,
        DialogInitialFocus
    ]
})
export class DialogModule {}
