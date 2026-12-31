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

/** The drawer's heading, which names it. */
@Directive({ selector: '[drawerTitle]' })
export class DrawerTitle extends ModalTitle {}

/** Row for the title and its controls. A `drawerClose` in it replaces the drawer's own. */
@Directive({
    selector: '[drawerHeader]',
    providers: [{ provide: ModalHeader, useExisting: forwardRef(() => DrawerHeader) }]
})
export class DrawerHeader extends ModalHeader {}

/** The drawer's body, which grows and scrolls. `flush` drops its padding and scroll. */
@Directive({ selector: '[drawerContent]' })
export class DrawerContent extends ModalContent {}

/** A row pinned below the content, for a user card, a status line or the actions. */
@Directive({ selector: '[drawerFooter]' })
export class DrawerFooter extends ModalFooter {}

/** The drawer's row of buttons, on its own or inside the footer. */
@Directive({ selector: '[drawerActions]' })
export class DrawerActions extends ModalActions {}

/** Closes the drawer when clicked, with the bound value, or `undefined` as a bare attribute. */
@Directive({ selector: '[drawerClose]' })
export class DrawerClose extends ModalClose {
    /** The result the drawer closes with. */
    readonly drawerClose = input<unknown, unknown>(undefined, { transform: modalCloseResult });

    protected _result(): unknown {
        return this.drawerClose();
    }
}

/** Marks the element that takes focus when the drawer opens. */
@Directive({ selector: '[drawerInitialFocus]' })
export class DrawerInitialFocus extends ModalInitialFocus {}
