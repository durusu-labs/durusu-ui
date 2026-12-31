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

/** The dialog, its trigger and its content slots, as one import. */
const DIALOG_DECLARATIONS = [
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
];

/** Module that provides the dialog, its trigger and its content slots. */
@NgModule({
    imports: DIALOG_DECLARATIONS,
    exports: DIALOG_DECLARATIONS
})
export class DialogModule {}
