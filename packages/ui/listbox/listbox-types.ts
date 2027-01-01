import { Listbox } from './listbox';

/** Event emitted by `selectionChange` when the user chooses, removes or clears. */
export interface ListboxChange {
    /** The listbox that changed. */
    readonly source: Listbox;
    /** The value now: an array when the listbox is `multiple`. */
    readonly value: unknown;
}

/** Function that compares two values, such as objects fetched again with the same ID. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ListboxCompareFn = (first: any, second: any) => boolean;
