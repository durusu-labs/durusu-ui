import { Switch } from './switch';

/** Position of the label relative to the switch. */
export type SwitchLabelPosition = 'before' | 'after';

/** Action on click, Space or Enter. `noop` leaves the switch to its owner. */
export type SwitchClickAction = 'toggle' | 'noop';

/** State that an icon shows in. */
export type SwitchIconState = 'checked' | 'unchecked';

/** Change event emitted when the user turns the switch on or off. */
export interface SwitchChange {
    /** Switch that changed. */
    readonly source: Switch;
    /** Whether the switch is now on. */
    readonly checked: boolean;
    /** Form value of the switch. */
    readonly value: unknown;
}
