import { Signal } from '@angular/core';
import { PickerControl, PlainTime, TimeFilter } from '@durusu/base/datetime';
import { defineFieldSlot } from '@durusu/base/forms';
import { injectFieldContext } from '@durusu/ui/field';

/** Function that decides which times are allowed. */
export type TimepickerFilter = TimeFilter;

/** A plain time such as `'14:30'`, or a `Date`'s time of day. */
export type TimepickerTime = PlainTime | Date;

/**
 * Input that a timepicker reads from and writes to.
 * @docs-private
 */
export interface TimepickerInputRef {
    readonly min: Signal<PlainTime | null>;
    readonly max: Signal<PlainTime | null>;
    readonly timeFilter: Signal<TimepickerFilter | null>;
    /** Whether the input is disabled. */
    readonly disabled: Signal<boolean>;
    /** Time held by the input. */
    readonly time: Signal<PlainTime | null>;
    /** Element that the list lines up with. */
    origin(): HTMLElement;
    /** Id of the field's label, which names the list. */
    fieldLabelId(): string | null;
    /** Focuses the input with the caret at the end. */
    focusAtEnd(): void;
    /** Writes a time picked in the list. */
    _pick(time: PlainTime): void;
}

/**
 * Timepicker that an input and a toggle control.
 * @docs-private
 */
export interface TimepickerHost extends PickerControl {
    readonly disabled: Signal<boolean>;
    /** Id of the listbox while it is on the page, for `aria-controls`. */
    readonly _shownListId: Signal<string | null>;
    /** Id of the active row. */
    readonly _activeId: Signal<string | null>;
    /** Format of the times. */
    readonly _format: Signal<Intl.DateTimeFormatOptions>;
    /** Whether times include seconds. */
    readonly _showSeconds: Signal<boolean>;
    toggle(): void;
    _register(input: TimepickerInputRef): void;
    _unregister(input: TimepickerInputRef): void;
    /** Moves the list to the time typed. */
    _onTyped(time: PlainTime | null): void;
    /** Handles keys in the input. */
    _onInputKeydown(event: KeyboardEvent): void;
}

/** Timepicker of each field. */
const fieldTimepicker = defineFieldSlot<TimepickerHost>(injectFieldContext);

/**
 * Registers a timepicker with its field.
 * @docs-private
 */
export const registerFieldTimepicker = fieldTimepicker.register;

/**
 * Injects the timepicker of the current field.
 * @docs-private
 */
export const injectFieldTimepicker = fieldTimepicker.inject;
