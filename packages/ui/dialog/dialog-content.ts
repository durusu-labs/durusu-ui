import { Directive, forwardRef, input } from '@angular/core';
import {
    ModalActions,
    ModalClose,
    modalCloseResult,
    ModalContent,
    ModalFooter,
    ModalHeader,
    ModalInitialFocus,
    ModalTitle
} from '@durusu/base/modal';

/** The dialog's heading, which names it. */
@Directive({ selector: '[dialogTitle]' })
export class DialogTitle extends ModalTitle {}

/** Row for the title and its controls. A `dialogClose` in it replaces the dialog's own. */
@Directive({
    selector: '[dialogHeader]',
    providers: [{ provide: ModalHeader, useExisting: forwardRef(() => DialogHeader) }]
})
export class DialogHeader extends ModalHeader {}

/** The dialog's body, which scrolls. `flush` drops its padding and scroll. */
@Directive({ selector: '[dialogContent]' })
export class DialogContent extends ModalContent {}

/** A row pinned below the content, for a user card, a status line or the actions. */
@Directive({ selector: '[dialogFooter]' })
export class DialogFooter extends ModalFooter {}

/** The dialog's row of buttons, on its own or inside the footer. */
@Directive({ selector: '[dialogActions]' })
export class DialogActions extends ModalActions {}

/** Closes the dialog when clicked, with the bound value, or `undefined` as a bare attribute. */
@Directive({ selector: '[dialogClose]' })
export class DialogClose extends ModalClose {
    /** The result the dialog closes with. */
    readonly dialogClose = input<unknown, unknown>(undefined, { transform: modalCloseResult });

    protected _result(): unknown {
        return this.dialogClose();
    }
}

/** Marks the element that takes focus when the dialog opens. */
@Directive({ selector: '[dialogInitialFocus]' })
export class DialogInitialFocus extends ModalInitialFocus {}
