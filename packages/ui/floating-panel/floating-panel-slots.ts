import { Directive } from '@angular/core';
import { ModalContent, ModalFooter } from '@durusu/base/modal';

/** The panel's body, which scrolls. `flush` drops its padding and scroll. */
@Directive({ selector: '[floatingPanelContent]' })
export class FloatingPanelContent extends ModalContent {}

/** A row pinned below the content, for a status line or the panel's buttons. */
@Directive({ selector: '[floatingPanelFooter]' })
export class FloatingPanelFooter extends ModalFooter {}
