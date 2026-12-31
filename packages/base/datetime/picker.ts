import { effect, Signal, untracked } from '@angular/core';
import { isEscapeDismissal } from '@durusu/base/a11y';
import { connectedFlipChain, ConnectedPosition } from '@durusu/base/overlay';
import { devWarning } from '@durusu/base/utils';
import { listTimes, TimeListItem, TimeListOptions } from './time-text';

/** Side of its input a picker's panel opens on, when there is room. */
export type PickerPosition = 'bottom' | 'top';

/** Edge of its input a picker's panel lines up with. */
export type PickerAlign = 'start' | 'end';

/** Interval a picker lists times at when neither its own nor its config's is a length. */
const DEFAULT_INTERVAL = 30;

/**
 * What a date or time input opens and closes its picker by.
 * @docs-private
 */
export interface PickerControl {
    /** Whether the picker's panel is open. */
    readonly panelOpen: Signal<boolean>;
    open(): void;
    close(): void;
}

/**
 * Registers an input with the picker it finds, and again whenever it finds another, until the input
 * is destroyed. Must be called in an injection context.
 * @docs-private
 */
export function registerWithPicker<Input>(
    input: Input,
    picker: Signal<{ _register(input: Input): void; _unregister(input: Input): void } | null>
): void {
    effect(onCleanup => {
        const found = picker();
        if (!found) return;
        untracked(() => found._register(input));
        onCleanup(() => untracked(() => found._unregister(input)));
    });
}

/**
 * Handles the keys of an input whose picker is a dialog: Alt+Down Arrow opens it, and Escape or
 * Alt+Up Arrow close it.
 * @docs-private
 */
export function onPickerKeydown(event: KeyboardEvent, picker: PickerControl | null): void {
    if (!picker) return;
    if (picker.panelOpen()) {
        const escape = isEscapeDismissal(event);
        if (!escape && !(event.altKey && event.key === 'ArrowUp')) return;
        // An Escape taken here must not close a dialog around the field too.
        if (escape) event.stopPropagation();
        event.preventDefault();
        picker.close();
    } else if (event.altKey && event.key === 'ArrowDown') {
        event.preventDefault();
        picker.open();
    }
}

/**
 * Lists a picker's times. An interval that is no length gives way to the config's, with a warning.
 * @param selector The picker's selector, such as `durusu-timepicker`.
 * @param options What to list, at the picker's own interval.
 * @param fallback The config's interval.
 * @docs-private
 */
export function pickerTimes(
    selector: string,
    options: TimeListOptions,
    fallback: number | string
): readonly TimeListItem[] {
    for (const interval of [options.interval, fallback, DEFAULT_INTERVAL]) {
        const times = listTimes({ ...options, interval });
        if (times) return times;
        devWarning(`${selector}: the interval "${interval}" is no length, so it is not used.`);
    }
    return [];
}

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
