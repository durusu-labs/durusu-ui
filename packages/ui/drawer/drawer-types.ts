import { ModalAutoFocus, ModalCanDismiss, ModalRole } from '@durusu/base/modal';

/** Possible edges of the viewport a drawer slides in from. `start` and `end` mirror under RTL. */
export type DrawerPosition = 'start' | 'end' | 'top' | 'bottom';

/** Possible roles of a modal drawer. `alertdialog` is for urgent or destructive confirmations. */
export type DrawerRole = ModalRole;

/** Possible places focus lands when a drawer opens. `false` leaves it where it is. */
export type DrawerAutoFocus = ModalAutoFocus;

/** Whether Escape or a scrim click may close the drawer. A function may answer later. */
export type DrawerCanDismiss = ModalCanDismiss;
