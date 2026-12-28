import { Select } from './select';

/** Possible reasons the panel closed. `undefined` when `close()` was called. */
export type SelectCloseReason = 'click' | 'escape' | 'tab' | 'select' | undefined;

/** Event emitted by `selectionChange` when the user chooses or clears. */
export interface SelectChange {
    /** Select that changed. */
    readonly source: Select;
    /** Value of the select: an array when `multiple`. */
    readonly value: unknown;
}

/**
 * Function that returns whether two values are the same choice. 
 * Its parameters are `any` so a function typed to your values fits.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type SelectCompareFn = (first: any, second: any) => boolean;
