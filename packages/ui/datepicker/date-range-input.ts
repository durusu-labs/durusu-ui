import {
    afterEveryRender,
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    Directive,
    ElementRef,
    forwardRef,
    inject,
    InjectionToken,
    input,
    Signal,
    signal,
    ViewEncapsulation
} from '@angular/core';
import { NG_VALIDATORS, NG_VALUE_ACCESSOR, ValidationErrors } from '@angular/forms';
import { IdGenerator } from '@durusu/base/a11y';
import {
    onPickerKeydown,
    PlainDate,
    PlainTime,
    registerWithPicker,
    toPlainDate
} from '@durusu/base/datetime';
import { ControlError, FormBinding, ShowErrors } from '@durusu/base/forms';
import { textOr, valueOr } from '@durusu/base/utils';
import { classMap, Size } from '@durusu/ui/common';
import { BoxedFieldControl, connectToField, FieldContext } from '@durusu/ui/field';
import { connectToInputGroup, InputGroupContext } from '@durusu/ui/input-group';
import {
    CalendarDateFilter,
    CalendarSelectionMode,
    CalendarValue,
    DateRange,
    isDateRange
} from '@durusu/ui/calendar';
import { DateConstraints, DateInputBase } from './date-input-base';
import { injectDatepickerConfig, injectDatepickerLabels } from './datepicker-config';
import { DatepickerHost, DatepickerInputRef, injectFieldDatepicker } from './datepicker-host';

/**
 * What a range's ends read from their range input.
 * @docs-private
 */
export interface DateRangeParent {
    readonly min: Signal<PlainDate | null>;
    readonly max: Signal<PlainDate | null>;
    readonly dateFilter: Signal<CalendarDateFilter | null>;
    readonly disabledInput: Signal<boolean>;
    readonly showErrors: Signal<ShowErrors | undefined>;
    _start(): DateRangePart | undefined;
    _end(): DateRangePart | undefined;
    _onPartKeydown(event: KeyboardEvent): void;
}

/**
 * Injection token that provides a range input to its ends.
 * @docs-private
 */
export const DURUSU_DATE_RANGE_PARENT = new InjectionToken<DateRangeParent>(
    'DURUSU_DATE_RANGE_PARENT'
);

/**
 * One end of a date range input.
 * @docs-private
 */
@Directive()
export abstract class DateRangePart extends DateInputBase<PlainDate> {
    protected readonly _parent = inject(DURUSU_DATE_RANGE_PARENT);
    private readonly _datepickerConfig = injectDatepickerConfig();
    protected readonly _datepickerLabels = injectDatepickerLabels();

    /** Token format of this end, such as `'dd/mm/yyyy'`. Defaults to the locale's. */
    readonly dateFormat = input<string | undefined>(undefined);

    /**
     * This end's form, for the range input's errors, required and disabled states.
     * @docs-private
     */
    readonly _form = new FormBinding(
        this._element,
        () => this._parent.showErrors() ?? this._datepickerConfig.showErrors
    );

    /** Whether this end is disabled, by its form or with its range. */
    readonly disabled = computed(
        () => (this._form.disabled() ?? this._formDisabled()) || this._parent.disabledInput()
    );

    /**
     * This end's text, or its placeholder: whether it shows anything.
     * @docs-private
     */
    readonly _text = signal('');

    /**
     * Text that sizes this end: the wider of its value and placeholder.
     * @docs-private
     */
    readonly _sizing = signal<readonly [string, string]>(['', '']);

    /** Whether this end has focus. */
    readonly _focused = signal(false);

    constructor() {
        super();
        // After each render, since a form or a late placeholder may change the size.
        afterEveryRender({
            read: () => {
                this._form.sync();
                this._sizeToText();
            }
        });
    }

    protected _constraints(): DateConstraints {
        return {
            min: this._parent.min(),
            max: this._parent.max(),
            filter: this._parent.dateFilter()
        };
    }

    protected _dateFormat(): string | undefined {
        return this.dateFormat();
    }

    protected _parseText(text: string): PlainDate | null {
        return this._parseDay(text);
    }

    protected _formatValue(day: PlainDate): string {
        return this._formatDay(day);
    }

    protected _deserialize(value: unknown): PlainDate | null {
        return toPlainDate(value);
    }

    protected _limited(day: PlainDate): readonly PlainDate[] {
        return [day];
    }

    protected override _hostBindsDisabled(): boolean {
        return true;
    }

    /** Gets the other end of the range. */
    protected abstract _other(): DateRangePart | undefined;

    protected override _afterInput(date: PlainDate | null): void {
        super._afterInput(date);
        this._sizeToText();
        this._other()?._revalidate();
    }

    protected override _afterText(): void {
        this._sizeToText();
    }

    /**
     * A pick from the calendar: the other end checks the order again.
     * @docs-private
     */
    override _commit(date: PlainDate | null): void {
        super._commit(date);
        this._other()?._revalidate();
    }

    /** @docs-private */
    protected _sizeToText(): void {
        const { value, placeholder } = this._element;
        this._text.set(value || placeholder || '');
        const [shownValue, shownPlaceholder] = this._sizing();
        if (shownValue !== value || shownPlaceholder !== placeholder)
            this._sizing.set([value, placeholder]);
    }

    /** @docs-private */
    protected _onFocus(): void {
        this._focused.set(true);
    }

    /** @docs-private */
    protected _onBlur(): void {
        this._focused.set(false);
        this._onBlurEvent();
    }

    /**
     * A host listener's `$event` is the base `Event`.
     * @docs-private
     */
    protected _onKeydown(event: Event): void {
        this._parent._onPartKeydown(event as KeyboardEvent);
    }
}

const PART_HOST = {
    autocomplete: 'off',
    '[disabled]': 'disabled()',
    '[attr.aria-invalid]': '_form.errorState() || null',
    '(input)': '_onInputEvent()',
    '(change)': '_onChangeEvent()',
    '(focus)': '_onFocus()',
    '(blur)': '_onBlur()',
    '(keydown)': '_onKeydown($event)'
};

/** Directive that makes an input the start of a `durusu-date-range-input`. */
@Directive({
    selector: 'input[dateRangeStart]',
    exportAs: 'dateRangeStart',
    providers: [
        { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => DateRangeStart), multi: true },
        { provide: NG_VALIDATORS, useExisting: forwardRef(() => DateRangeStart), multi: true }
    ],
    host: {
        ...PART_HOST,
        class: 'duc-date-range-input__part duc-date-range-input__start',
        '[attr.aria-label]': '_datepickerLabels.startDate'
    }
})
export class DateRangeStart extends DateRangePart {
    protected _other(): DateRangePart | undefined {
        return this._parent._end();
    }

    /** A start after the end: `dateRangeStartAfterEnd`. */
    protected override _extraErrors(value: PlainDate): ValidationErrors | null {
        const end = this._parent._end()?.date();
        return end && value > end ? { dateRangeStartAfterEnd: { end, actual: value } } : null;
    }
}

/** Directive that makes an input the end of a `durusu-date-range-input`. */
@Directive({
    selector: 'input[dateRangeEnd]',
    exportAs: 'dateRangeEnd',
    providers: [
        { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => DateRangeEnd), multi: true },
        { provide: NG_VALIDATORS, useExisting: forwardRef(() => DateRangeEnd), multi: true }
    ],
    host: {
        ...PART_HOST,
        class: 'duc-date-range-input__part duc-date-range-input__end',
        '[attr.aria-label]': '_datepickerLabels.endDate'
    }
})
export class DateRangeEnd extends DateRangePart {
    protected _other(): DateRangePart | undefined {
        return this._parent._start();
    }

    /** An end before the start: `dateRangeEndBeforeStart`. */
    protected override _extraErrors(value: PlainDate): ValidationErrors | null {
        const start = this._parent._start()?.date();
        return start && value < start
            ? { dateRangeEndBeforeStart: { start, actual: value } }
            : null;
    }
}

/** Component that holds the start and end inputs of a date range as one field control. */
@Component({
    selector: 'durusu-date-range-input',
    exportAs: 'durusuDateRangeInput',
    template: `
        <span class="duc-date-range-input__slot">
            <ng-content select="input[dateRangeStart]" />
            <span class="duc-date-range-input__mirror" aria-hidden="true"
                ><span>{{ _start()?._sizing()?.[0] }}</span
                ><span>{{ _start()?._sizing()?.[1] }}</span></span
            >
        </span>
        <span class="duc-date-range-input__separator" aria-hidden="true">{{ separator() }}</span>
        <span class="duc-date-range-input__slot">
            <ng-content select="input[dateRangeEnd]" />
            <span class="duc-date-range-input__mirror" aria-hidden="true"
                ><span>{{ _end()?._sizing()?.[0] }}</span
                ><span>{{ _end()?._sizing()?.[1] }}</span></span
            >
        </span>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    providers: [
        { provide: DURUSU_DATE_RANGE_PARENT, useExisting: forwardRef(() => DateRangeInput) }
    ],
    host: {
        role: 'group',
        '[class]': '_hostClasses()',
        '[id]': 'id()',
        '[attr.aria-labelledby]': '_field?.labelId() || _group?.labelId() || null',
        '[attr.aria-describedby]': '_field?.describedBy() || _group?.describedBy() || null',
        '(click)': '_onBoxClick($event)'
    }
})
export class DateRangeInput implements BoxedFieldControl, DateRangeParent, DatepickerInputRef {
    private readonly _host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    protected readonly _field: FieldContext | null;
    protected readonly _group: InputGroupContext | null;
    private readonly _fieldPicker = injectFieldDatepicker();

    private readonly _generatedId = inject(IdGenerator).nextId('duc-date-range-input-');

    /** ID of the group. Generated when not given. */
    readonly id = input(this._generatedId, { transform: textOr(this._generatedId) });

    /** The picker the range input opens. Defaults to its field's. */
    readonly picker = input<DatepickerHost | undefined>(undefined);

    /** Earliest day allowed at either end: a plain date, or a `Date`'s day. */
    // eslint-disable-next-line @angular-eslint/no-input-rename
    readonly minInput = input<PlainDate | Date | null | undefined>(null, { alias: 'min' });

    /** Latest day allowed at either end. */
    // eslint-disable-next-line @angular-eslint/no-input-rename
    readonly maxInput = input<PlainDate | Date | null | undefined>(null, { alias: 'max' });

    /** Earliest day allowed, as a plain date. */
    readonly min = computed(() => toPlainDate(this.minInput()));

    /** Latest day allowed, as a plain date. */
    readonly max = computed(() => toPlainDate(this.maxInput()));

    /** Function that says which days are allowed within the limits. */
    readonly dateFilter = input<CalendarDateFilter | null>(null);

    /** Text between the two inputs. Defaults to `'–'`. */
    readonly separator = input('–', { transform: valueOr('–') });

    /** Whether both ends are disabled. */
    // eslint-disable-next-line @angular-eslint/no-input-rename
    readonly disabledInput = input(false, { alias: 'disabled', transform: booleanAttribute });

    /** Whether a range is required, when no form says so. The field marks it. */
    // eslint-disable-next-line @angular-eslint/no-input-rename
    readonly requiredInput = input(false, { alias: 'required', transform: booleanAttribute });

    /** When an invalid end shows its errors. Defaults to the config's. */
    readonly showErrors = input<ShowErrors | undefined>(undefined);

    /** @docs-private */
    readonly _start = contentChild(DateRangeStart);

    /** @docs-private */
    readonly _end = contentChild(DateRangeEnd);

    /**
     * The picker the range input opens: the one named, or its field's.
     * @docs-private
     */
    readonly _picker = computed<DatepickerHost | null>(() => this.picker() ?? this._fieldPicker());

    /** Implemented as part of `DatepickerInputRef`: a range. */
    readonly selectionMode = computed<CalendarSelectionMode>(() => 'range');

    /** Implemented as part of `DatepickerInputRef`: a range has no time. */
    readonly withTime = computed(() => false);

    /**
     * Implemented as part of `BoxedFieldControl`: the control sits in the field's box.
     * @docs-private
     */
    readonly boxed = true;

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly boxElement = this._host;

    /**
     * Size of the inputs' own box: their field's, or else medium.
     * @docs-private
     */
    readonly size = computed<Size>(() => this._field?.size() ?? 'medium');

    readonly controlType = 'date-range-input';

    /** Implemented as part of `BoxedFieldControl`: a group, which the field's label names. */
    readonly labelable = false;

    /** The range: each end's day, or `null`. */
    readonly value = computed<DateRange>(() => ({
        start: this._start()?.date() ?? null,
        end: this._end()?.date() ?? null
    }));

    /** Implemented as part of `BoxedFieldControl`. */
    readonly disabled = computed(
        () => this.disabledInput() || (!!this._start()?.disabled() && !!this._end()?.disabled())
    );

    /** Implemented as part of `BoxedFieldControl`. */
    readonly required = computed(
        () =>
            this.requiredInput() ||
            !!this._start()?._form.required() ||
            !!this._end()?._form.required()
    );

    /** Implemented as part of `BoxedFieldControl`. */
    readonly errorState = computed(
        () => !!this._start()?._form.errorState() || !!this._end()?._form.errorState()
    );

    /** Implemented as part of `BoxedFieldControl`: the errors of the start, then the end's. */
    readonly errors = computed<readonly ControlError[]>(() => [
        ...(this._start()?._form.errors() ?? []),
        ...(this._end()?._form.errors() ?? [])
    ]);

    /** Implemented as part of `BoxedFieldControl`. Also true while the panel has focus. */
    readonly focused = computed(
        () =>
            !!this._start()?._focused() ||
            !!this._end()?._focused() ||
            !!this._picker()?.panelOpen()
    );

    /** Implemented as part of `BoxedFieldControl`: a placeholder or text keeps the label clear. */
    readonly empty = computed(() => !this._start()?._text() && !this._end()?._text());

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-date-range-input',
            modifiers: [
                this._group ? 'bare' : 'boxed',
                !this._group && this.size(),
                this.focused() && 'focused',
                this.disabled() && 'disabled',
                this.errorState() && 'invalid'
            ]
        })
    );

    constructor() {
        this._group = connectToInputGroup(this);
        this._field = this._group ? null : connectToField(this);
        registerWithPicker(this, this._picker);
    }

    /** Focuses the first empty end, or the start. */
    focus(): void {
        const start = this._start();
        const end = this._end();
        if (start?._focused() || end?._focused()) return;
        // The input itself is focused, by its own method.
        // eslint-disable-next-line no-restricted-syntax
        (start && !start.date() ? start : end && !end.date() ? end : start)?.focus();
    }

    /** Focuses the last end holding a day, with the caret after it. */
    focusAtEnd(): void {
        const start = this._start();
        const end = this._end();
        (end?.date() ? end : start?.date() ? start : (start ?? end))?.focusAtEnd();
    }

    /** @docs-private */
    calendarValue(): CalendarValue {
        return { ...this.value() };
    }

    /** @docs-private */
    timeValue(): PlainTime | null {
        return null;
    }

    /** @docs-private */
    startValue(): PlainDate | null {
        return this.value().start;
    }

    /**
     * Writes a pick: each end, told to its form.
     * @docs-private
     */
    write(value: CalendarValue): void {
        const range = isDateRange(value) ? value : { start: null, end: null };
        writeEnd(this._start(), range.start);
        writeEnd(this._end(), range.end);
    }

    /**
     * Focuses the start input on a click in the box beside the inputs.
     * @docs-private
     */
    protected _onBoxClick(event: MouseEvent): void {
        if (event.target === this._host && !this.disabled()) this.focus();
    }

    /** @docs-private */
    origin(): HTMLElement {
        return this._group?.box ?? this._host;
    }

    /**
     * Alt+Down Arrow opens. Escape and Alt+Up Arrow close.
     * @docs-private
     */
    _onPartKeydown(event: KeyboardEvent): void {
        onPickerKeydown(event, this._picker());
    }
}

/** Writes one end of a picked range. Only an end whose day changes emits. */
function writeEnd(end: DateRangePart | undefined, date: PlainDate | null): void {
    if (!end) return;
    if (end.date() === date) end._commit(date);
    else end._pick(date);
}
