import { Checkbox } from './checkbox';

/** Possible positions of the label relative to the box. */
export type CheckboxLabelPosition = 'before' | 'after';

/** Possible behaviours of a click or Space. */
export type CheckboxClickAction = 'toggle' | 'noop';

/** Possible states shown by a pseudo checkbox. */
export type PseudoCheckboxState = 'unchecked' | 'checked' | 'indeterminate';

/** Event emitted when the user checks or unchecks the box. */
export interface CheckboxChange {
    /** Checkbox that changed. */
    readonly source: Checkbox;
    /** Whether the checkbox is now checked. */
    readonly checked: boolean;
    /** Form value: `trueValue` or `falseValue`. */
    readonly value: unknown;
}
