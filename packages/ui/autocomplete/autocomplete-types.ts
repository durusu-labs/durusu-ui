import { AnyOption } from '@durusu/ui/option';
import { Autocomplete } from './autocomplete';

/** Function that gets a value's text. Typed `any` so typed functions pass strict templates. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AutocompleteDisplayFn = (value: any) => string;

/** Function that compares two values. Typed `any` so typed functions pass strict templates. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AutocompleteCompareFn = (first: any, second: any) => boolean;

/** Event emitted by `optionSelected` when the user takes a suggestion. */
export interface AutocompleteSelectedEvent {
    /** Autocomplete whose suggestion was selected. */
    readonly source: Autocomplete;
    /** Selected option. */
    readonly option: AnyOption;
    /** Value of the selected option. */
    readonly value: unknown;
}

/** Possible reasons the panel closed. `undefined` when `closePanel()` was called. */
export type AutocompleteCloseReason =
    'select' | 'enter' | 'escape' | 'click' | 'blur' | 'tab' | 'empty' | undefined;
