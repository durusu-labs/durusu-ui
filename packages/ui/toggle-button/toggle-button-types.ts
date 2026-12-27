import { InjectionToken } from '@angular/core';
import { ToggleButton } from './toggle-button';
import { ToggleGroup } from './toggle-group';

/** Change event emitted when the user presses a toggle in a group. */
export interface ToggleButtonChange<T = unknown> {
    /** Toggle that the user pressed. */
    readonly source: ToggleButton;
    /** Whether the toggle is now selected. */
    readonly checked: boolean;
    /** Value of the group. */
    readonly value: T;
}

/** Injection token for the toggle group. */
export const DURUSU_TOGGLE_GROUP = new InjectionToken<ToggleGroup>('ToggleGroup');
