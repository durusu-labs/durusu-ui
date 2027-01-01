import { InjectionToken, Signal } from '@angular/core';

/** Possible appearances of a split button. */
export type SplitButtonAppearance = 'filled' | 'tonal' | 'raised' | 'outlined';

/**
 * What an option reads of the split button it belongs to.
 * @docs-private
 */
export interface SplitButtonOptionHost {
    /** The option the action button takes. */
    readonly _chosen: Signal<unknown>;

    /** Makes an option the action. */
    _choose(option: unknown): void;
}

/**
 * Injection token that provides the split button to its options.
 * @docs-private
 */
export const DURUSU_SPLIT_BUTTON = new InjectionToken<SplitButtonOptionHost>('SplitButton');

/** Possible types of a split button's action. */
export type SplitButtonType = 'button' | 'submit' | 'reset';
