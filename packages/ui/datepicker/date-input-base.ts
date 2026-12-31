import { Directive, inject, output } from '@angular/core';
import {
    comparePlainDates,
    DateTimeConstraints,
    DateTimeErrorKeys,
    DateTimeInputBase,
    formatDateTokens,
    parseDateTokens,
    PlainDate,
    parsePlainDate
} from '@durusu/base/datetime';
import { TextInput } from '@durusu/ui/input';
import { injectDatepickerConfig } from './datepicker-config';

/** The limits a date input checks its days against. */
export type DateConstraints = DateTimeConstraints<PlainDate>;

/** The keys of a date input's validation errors. */
const DATE_ERRORS: DateTimeErrorKeys = {
    parse: 'datepickerParse',
    min: 'datepickerMin',
    max: 'datepickerMax',
    filter: 'datepickerFilter'
};

/**
 * Base of the inputs that hold dates: the datepicker's, and each end of a range's.
 * @docs-private
 */
@Directive()
export abstract class DateInputBase<V> extends DateTimeInputBase<V, PlainDate> {
    /** How days are written without tokens. */
    private readonly _inputFormat = injectDatepickerConfig().inputFormat;

    /** `durusuInput` on the same element, which applies a form's disabled state itself. */
    protected readonly _textInput = inject(TextInput, { self: true, optional: true });

    protected readonly _errorKeys = DATE_ERRORS;

    /** The value, or `null` when the input is empty or holds text that is no date. */
    readonly date = this._current;

    /** Emits the value at each keystroke that changes it. */
    readonly dateInput = output<V | null>();

    /** Emits the value when it changes for good: picked, or typed and left. */
    readonly dateChange = output<V | null>();

    protected abstract override _constraints(): DateConstraints;

    /** Gets the token format days are typed and written in, or `undefined` for the locale's. */
    protected abstract _dateFormat(): string | undefined;

    /** Whether the host binds `disabled` itself, as a range's ends do with their range's. */
    protected _hostBindsDisabled(): boolean {
        return false;
    }

    protected override _textForm(): unknown {
        return this._dateFormat();
    }

    protected override _disabledAppliedElsewhere(): boolean {
        return !!this._textInput || this._hostBindsDisabled();
    }

    protected override _afterInput(value: V | null): void {
        this.dateInput.emit(value);
    }

    /**
     * The input's own change: typed, then left.
     * @docs-private
     */
    protected _onChangeEvent(): void {
        this.dateChange.emit(this.date());
    }

    /**
     * Takes a pick from the calendar.
     * @docs-private
     */
    _pick(value: V | null): void {
        this._commit(value);
        this.dateInput.emit(value);
        this.dateChange.emit(value);
    }

    protected _compare(first: PlainDate, second: PlainDate): number {
        return comparePlainDates(first, second);
    }

    /** Reads a typed day, or returns `null` for text that is no day. */
    protected _parseDay(text: string): PlainDate | null {
        const format = this._dateFormat();
        return format
            ? parseDateTokens(text.trim(), format, this._locale)
            : parsePlainDate(text, this._locale, this._inputFormat);
    }

    /** Writes a day as the input shows it. */
    protected _formatDay(day: PlainDate): string {
        const format = this._dateFormat();
        return format
            ? formatDateTokens(day, format, this._locale)
            : this._locale.format(day, this._inputFormat);
    }
}
