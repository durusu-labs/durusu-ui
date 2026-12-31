import { injectModalData, ModalContext, ModalRef } from '@durusu/base/modal';

/** Reference to an open dialog, shared with every modal surface. */
export const DialogRef = ModalRef;

/** An open dialog, which closes with a `Result`. */
export type DialogRef<Result = unknown> = ModalRef<Result>;

/** Context of a template opened in a dialog: the data, and the ref as `dialogRef`. */
export type DialogContext<Data = unknown, Result = unknown> = ModalContext<
    Data,
    Result,
    'dialogRef'
>;

/** Injects the data the dialog was opened with. */
export const injectDialogData: <Data = unknown>() => Data = injectModalData;
