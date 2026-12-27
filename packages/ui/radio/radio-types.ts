import { InjectionToken } from '@angular/core';
import { RadioButton, RadioGroup } from './radio';

/** Possible positions of a radio button's label relative to its mark. */
export type RadioLabelPosition = 'before' | 'after';

/** Event emitted by `change` on a button and its group when the user selects a button. */
export interface RadioChange {
    /** Button the user selected. */
    readonly source: RadioButton;
    /** Value of the button, now the group's. */
    readonly value: unknown;
}

/**
 * Function that returns whether two values are the same choice.
 * Its parameters are `any` so a function typed to your values fits.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type RadioCompareFn = (first: any, second: any) => boolean;

/** Token through which buttons inject their group, without pulling in its metadata. */
export const DURUSU_RADIO_GROUP = new InjectionToken<RadioGroup>('RadioGroup');
