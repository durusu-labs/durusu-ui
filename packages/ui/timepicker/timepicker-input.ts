import { computed, Directive, forwardRef, inject, input, output } from '@angular/core';
import { NG_VALIDATORS, NG_VALUE_ACCESSOR } from '@angular/forms';
import {
    comparePlainTimes,
    DateTimeConstraints,
    DateTimeErrorKeys,
    DateTimeInputBase,
    parsePlainTime,
    PlainTime,
    registerWithPicker,
    timeFormatOptions,
    toPlainTime
} from '@durusu/base/datetime';
import { injectFieldContext } from '@durusu/ui/field';
import { TextInput } from '@durusu/ui/input';
import { injectTimepickerConfig } from './timepicker-config';
import {
    injectFieldTimepicker,
    TimepickerFilter,
    TimepickerHost,
    TimepickerInputRef,
    TimepickerTime
} from './timepicker-host';

/** Keys of a time input's validation errors. */
const TIME_ERRORS: DateTimeErrorKeys = {
    parse: 'timepickerParse',
    min: 'timepickerMin',
    max: 'timepickerMax',
    filter: 'timepickerFilter'
};

/** Input that holds a time and opens a timepicker. Its form value is a plain time. */
@Directive({
    selector: 'input[timepickerInput]',
    exportAs: 'timepickerInput',
    providers: [
        { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => TimepickerInput), multi: true },
        { provide: NG_VALIDATORS, useExisting: forwardRef(() => TimepickerInput), multi: true }
    ],
    host: {
        // Focus stays on the combobox; the active time is its active descendant.
        role: 'combobox',
        autocomplete: 'off',
        'aria-autocomplete': 'none',
        'aria-haspopup': 'listbox',
        '[attr.aria-expanded]': '_picker()?.panelOpen() ?? false',
        '[attr.aria-controls]': '_picker()?._shownListId() ?? null',
        '[attr.aria-activedescendant]': '_picker()?._activeId() ?? null',
        '(input)': '_onInputEvent()',
        '(change)': '_onChangeEvent()',
        '(blur)': '_onBlurEvent()',
        '(click)': '_onClick()',
        '(keydown)': '_onKeydown($event)'
    }
})
export class TimepickerInput
    extends DateTimeInputBase<PlainTime, PlainTime>
    implements TimepickerInputRef
{
    private readonly _field = injectFieldContext();
    private readonly _config = injectTimepickerConfig();
    private readonly _fieldPicker = injectFieldTimepicker();

    /** `durusuInput` on the same element. */
    private readonly _textInput = inject(TextInput, { self: true, optional: true });

    protected readonly _errorKeys = TIME_ERRORS;

    /** Timepicker that the input opens. Defaults to its field's. */
    readonly timepicker = input<TimepickerHost | '' | undefined>(undefined, {
        alias: 'timepickerInput'
    });

    /** Earliest time allowed. */
    // eslint-disable-next-line @angular-eslint/no-input-rename
    readonly minInput = input<TimepickerTime | null | undefined>(null, { alias: 'min' });

    /** Latest time allowed. */
    // eslint-disable-next-line @angular-eslint/no-input-rename
    readonly maxInput = input<TimepickerTime | null | undefined>(null, { alias: 'max' });

    /** Earliest time allowed, as a plain time. */
    readonly min = computed(() => toPlainTime(this.minInput(), true));

    /** Latest time allowed, as a plain time. */
    readonly max = computed(() => toPlainTime(this.maxInput(), true));

    /** Function that decides which times are allowed. */
    readonly timeFilter = input<TimepickerFilter | null>(null);

    /** Time held by the input, or `null` when it holds none. */
    readonly time = this._current;

    /** Emits the time at each keystroke that changes it. */
    readonly timeInput = output<PlainTime | null>();

    /** Emits the time when it is picked, or typed and committed. */
    readonly timeChange = output<PlainTime | null>();

    /** Whether the input is disabled. */
    readonly disabled = computed(() => this._formDisabled() || !!this._textInput?.disabled());

    /**
     * Timepicker that the input opens.
     * @docs-private
     */
    readonly _picker = computed<TimepickerHost | null>(
        () => this.timepicker() || this._fieldPicker()
    );

    constructor() {
        super();
        registerWithPicker(this, this._picker);
    }

    protected _constraints(): DateTimeConstraints<PlainTime> {
        return { min: this.min(), max: this.max(), filter: this.timeFilter() };
    }

    protected _compare(first: PlainTime, second: PlainTime): number {
        return comparePlainTimes(first, second);
    }

    protected _limited(time: PlainTime): readonly PlainTime[] {
        return [time];
    }

    /** Rewrites the text when the clock or the seconds change. */
    protected override _textForm(): unknown {
        return this._formatOptions();
    }

    protected _parseText(text: string): PlainTime | null {
        return parsePlainTime(text, this._locale, this._seconds());
    }

    protected _formatValue(time: PlainTime): string {
        return this._locale.format(time, this._formatOptions());
    }

    /** Reads a plain time, a plain date-time or a `Date`. */
    protected _deserialize(value: unknown): PlainTime | null {
        return toPlainTime(value, this._seconds());
    }

    protected override _disabledAppliedElsewhere(): boolean {
        return !!this._textInput;
    }

    protected override _afterInput(time: PlainTime | null): void {
        this.timeInput.emit(time);
        this._picker()?._onTyped(time);
    }

    /**
     * Implemented as part of `TimepickerInputRef`.
     * @docs-private
     */
    origin(): HTMLElement {
        return this._field?.box() ?? this._element;
    }

    /**
     * Implemented as part of `TimepickerInputRef`.
     * @docs-private
     */
    fieldLabelId(): string | null {
        return this._field?.labelId() ?? null;
    }

    /**
     * Implemented as part of `TimepickerInputRef`.
     * @docs-private
     */
    _pick(time: PlainTime): void {
        this._commit(time);
        this.timeInput.emit(this.time());
        this.timeChange.emit(this.time());
    }

    /**
     * Emits the committed time on the input's native change.
     * @docs-private
     */
    protected _onChangeEvent(): void {
        this.timeChange.emit(this.time());
    }

    /** @docs-private */
    protected _onClick(): void {
        if (this._config.openOnClick && !this._element.readOnly) this._picker()?.open();
    }

    /** @docs-private */
    protected _onKeydown(event: Event): void {
        this._picker()?._onInputKeydown(event as KeyboardEvent);
    }

    /** Format of the text: the picker's, else the config's. */
    private _formatOptions(): Intl.DateTimeFormatOptions {
        return (
            this._picker()?._format() ??
            timeFormatOptions(this._config.clock, this._config.showSeconds, this._locale.locale())
        );
    }

    private _seconds(): boolean {
        return this._picker()?._showSeconds() ?? this._config.showSeconds;
    }
}
