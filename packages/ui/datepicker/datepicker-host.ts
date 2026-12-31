import { InjectionToken, Signal } from '@angular/core';
import { PickerControl, PlainDate, PlainTime } from '@durusu/base/datetime';
import { defineFieldSlot } from '@durusu/base/forms';
import { injectFieldContext } from '@durusu/ui/field';
import { CalendarDateFilter, CalendarSelectionMode, CalendarValue } from '@durusu/ui/calendar';

/**
 * What a picker reads from its input and writes to it.
 * @docs-private
 */
export interface DatepickerInputRef {
    /** What the input holds: one day, a range or several days. The picker follows it. */
    readonly selectionMode: Signal<CalendarSelectionMode>;
    /** Whether the input holds a day and a time, so the panel lists times beside the calendar. */
    readonly withTime: Signal<boolean>;
    readonly min: Signal<PlainDate | null>;
    readonly max: Signal<PlainDate | null>;
    readonly dateFilter: Signal<CalendarDateFilter | null>;
    /** Whether the input is disabled. The picker follows it, unless it is told otherwise. */
    readonly disabled: Signal<boolean>;
    /** Gets what the calendar shows as it opens: a day, a range or several days. */
    calendarValue(): CalendarValue;
    /** Gets a date-time's time, or `null` for none or for a date alone. */
    timeValue(): PlainTime | null;
    /** Gets the day the calendar opens on. */
    startValue(): PlainDate | null;
    /** Writes a pick, and tells the form. */
    write(value: CalendarValue, time: PlainTime | null): void;
    /** Gets what the panel lines up with: the field's box, or the input. */
    origin(): HTMLElement;
    focus(): void;
    /** Focuses the input with the caret after the date picked, where typing goes on. */
    focusAtEnd(): void;
}

/**
 * What an input and a toggle find: their field's picker, or the one they name.
 * @docs-private
 */
export interface DatepickerHost extends PickerControl {
    readonly disabled: Signal<boolean>;
    /** ID of the dialog, for `aria-controls` while it is open. */
    readonly id: string;
    /** How a time is written, on the picker's clock and with its seconds. */
    readonly _timeFormat: Signal<Intl.DateTimeFormatOptions>;
    /** Whether times carry seconds. */
    readonly _showSeconds: Signal<boolean>;
    toggle(): void;
    _register(input: DatepickerInputRef): void;
    _unregister(input: DatepickerInputRef): void;
}

/** The picker of each field, which the field's input and toggle find. */
const fieldDatepicker = defineFieldSlot<DatepickerHost>(injectFieldContext);

/**
 * Registers a picker as its field's. Does nothing outside a field.
 * @docs-private
 */
export const registerFieldDatepicker = fieldDatepicker.register;

/**
 * Gets the picker of the caller's field, or `null` when there is none.
 * @docs-private
 */
export const injectFieldDatepicker = fieldDatepicker.inject;

/**
 * What an actions bar's buttons do to the picker they are in.
 * @docs-private
 */
export interface DatepickerActionsHost {
    /** Writes what is picked in the panel, and closes it. */
    _apply(): void;
    /** Leaves the value as it was, and closes the panel. */
    close(): void;
}

/**
 * Injection token that provides the picker an actions bar is projected into.
 * @docs-private
 */
export const DURUSU_DATEPICKER_ACTIONS_HOST = new InjectionToken<DatepickerActionsHost>(
    'DURUSU_DATEPICKER_ACTIONS_HOST'
);
