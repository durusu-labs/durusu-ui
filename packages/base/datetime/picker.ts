import { connectedFlipChain, ConnectedPosition } from '@durusu/base/overlay';

/** Side of its input a picker's panel opens on, when there is room. */
export type PickerPosition = 'bottom' | 'top';

/** Edge of its input a picker's panel lines up with. */
export type PickerAlign = 'start' | 'end';

/**
 * Gets the positions a picker's panel tries against its input: the side asked for, 
 * then the other one.
 * @docs-private
 */
export function pickerPositions(position: PickerPosition, align: PickerAlign): ConnectedPosition[] {
    const above = position === 'top';
    return connectedFlipChain({
        originX: align,
        overlayX: align,
        originY: above ? 'top' : 'bottom',
        overlayY: above ? 'bottom' : 'top'
    });
}

/**
 * Warns that a picker was opened with no input bound to it.
 * @param selector The picker's selector, such as `durusu-datepicker`.
 * @docs-private
 */
export function pickerNoInputWarning(selector: string): string {
    return `${selector}: open() was called with no input. Bind an input to the picker first.`;
}

/**
 * Returns the error for a second input bound to one picker.
 * @param selector The picker's selector, such as `durusu-datepicker`.
 * @docs-private
 */
export function pickerTwoInputsError(selector: string): Error {
    return Error(`${selector}: two inputs are bound to one picker. Give each input its own.`);
}
