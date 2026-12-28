import { Combobox } from './combobox';

/** Possible reasons the panel closed. `undefined` when `close()` was called. */
export type ComboboxCloseReason =
    'select' | 'escape' | 'click' | 'blur' | 'tab' | 'empty' | undefined;

/** Event emitted when the user chooses, removes, creates or clears. */
export interface ComboboxChange {
    /** Combobox that changed. */
    readonly source: Combobox;
    /** Value after the change; an array when `multiple`. */
    readonly value: unknown;
}

/** Event emitted when an item made from typed text is chosen. */
export interface ComboboxCreated {
    /** Text the item was made from. */
    readonly text: string;
    /** Item that `createWith` made. */
    readonly item: unknown;
}

/** Function that compares two values. Typed `any` so typed functions are accepted. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ComboboxCompareFn = (first: any, second: any) => boolean;

/** Function that makes a new item from typed text that matches no option. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ComboboxCreateFn = (text: string) => any;
