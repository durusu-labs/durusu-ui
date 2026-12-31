import { injectModalData, ModalRef } from '@durusu/base/modal';

/** Reference to an open drawer, shared with every modal surface. */
export const DrawerRef = ModalRef;

/** An open drawer, which closes with a `Result`. */
export type DrawerRef<Result = unknown> = ModalRef<Result>;

/** Context of a template opened in a drawer. */
export interface DrawerContext<Data = unknown, Result = unknown> {
    /** The data the drawer was opened with. */
    $implicit: Data;
    /** The open drawer. */
    drawerRef: DrawerRef<Result>;
}

/** Injects the data the drawer was opened with. */
export const injectDrawerData: <Data = unknown>() => Data = injectModalData;
