import { ModalAutoFocus, ModalCanDismiss, ModalRole } from '@durusu/base/modal';
import { GlobalAnchor, GlobalOffsets } from '@durusu/base/overlay';

/** Possible roles of a dialog. `alertdialog` is for urgent or destructive confirmations. */
export type DialogRole = ModalRole;

/** Possible places focus lands when a dialog opens. `false` leaves it where it is. */
export type DialogAutoFocus = ModalAutoFocus;

/** Possible places of a dialog: a point of the viewport, or distances from its sides. */
export type DialogPosition = GlobalAnchor | GlobalOffsets;

/** Whether Escape or a backdrop click may close the dialog. A function may answer later. */
export type DialogCanDismiss = ModalCanDismiss;

/** Whether a dialog fills the screen: always, never, or `'auto'` where `fullscreenMedia` holds. */
export type DialogFullscreen = boolean | 'auto';
