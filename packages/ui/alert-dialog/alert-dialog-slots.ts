import { DestroyRef, Directive, ElementRef, inject, input } from '@angular/core';
import {
    ModalActions,
    ModalClose,
    modalCloseResult,
    ModalContainer,
    ModalContent,
    ModalInitialFocus,
    ModalTitle
} from '@durusu/base/modal';

/** The alert dialog's heading, which names it: the question it asks. */
@Directive({ selector: '[alertDialogTitle]' })
export class AlertDialogTitle extends ModalTitle {}

/** The text under the title, which describes the alert dialog: what going ahead does. */
@Directive({ selector: '[alertDialogDescription]', host: { class: 'duc-dialog__message' } })
export class AlertDialogDescription extends ModalContent {}

/** The alert dialog's row of buttons, with Cancel first and the action last. */
@Directive({ selector: '[alertDialogActions]' })
export class AlertDialogActions extends ModalActions {}

/**
 * The button that backs out, which closes the alert dialog with `false`.
 * Focus starts on it, so that a stray Enter keeps what is there.
 */
@Directive({ selector: '[alertDialogCancel]' })
export class AlertDialogCancel extends ModalClose {
    constructor() {
        super();
        const container = inject(ModalContainer);
        const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
        // An element marked with `alertDialogInitialFocus` keeps the focus it asked for.
        container._initialFocus ??= element;
        inject(DestroyRef).onDestroy(() => {
            if (container._initialFocus === element) container._initialFocus = null;
        });
    }

    protected _result(): unknown {
        return false;
    }
}

/**
 * The button that goes ahead, which closes the alert dialog with `true`,
 * or with the value bound to it.
 */
@Directive({ selector: '[alertDialogAction]' })
export class AlertDialogAction extends ModalClose {
    /** The result the alert dialog closes with. Defaults to `true`. */
    readonly alertDialogAction = input<unknown, unknown>(undefined, {
        transform: modalCloseResult
    });

    protected _result(): unknown {
        return this.alertDialogAction() ?? true;
    }
}

/** Marks the element that takes focus when the alert dialog opens, in place of Cancel. */
@Directive({
    selector: '[alertDialogInitialFocus]'
})
export class AlertDialogInitialFocus extends ModalInitialFocus {}
