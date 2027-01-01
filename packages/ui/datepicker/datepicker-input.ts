import {
    booleanAttribute,
    computed,
    Directive,
    effect,
    forwardRef,
    inject,
    input,
    untracked
} from '@angular/core';
import { NG_VALIDATORS, NG_VALUE_ACCESSOR } from '@angular/forms';
import { SharedResizeObserver } from '@durusu/base/observers';
import { Platform } from '@durusu/base/platform';
import {
    isEmptyFormValue,
    onPickerKeydown,
    parsePlainTime,
    PlainDate,
    plainDateTime,
    PlainDateTime,
    PlainTime,
    registerWithPicker,
    splitPlainDateTime,
    timeFormatOptions,
    toPlainDate,
    toPlainDateTime
} from '@durusu/base/datetime';
import { valueOr } from '@durusu/base/utils';
import { injectFieldContext } from '@durusu/ui/field';
import { CalendarDateFilter, CalendarSelectionMode, CalendarValue } from '@durusu/ui/calendar';
import { DateConstraints, DateInputBase } from './date-input-base';
import { injectDatepickerConfig, injectDatepickerLabels } from './datepicker-config';
import { DatepickerHost, DatepickerInputRef, injectFieldDatepicker } from './datepicker-host';

/** Possible values of a date input: a plain date, several, or a plain date-time. */
export type DatepickerValue = PlainDate | readonly PlainDate[] | PlainDateTime;

/** What the input holds, as one word. */
type DateInputType = 'single' | 'multiple' | 'date-time';

/** Directive that makes an `<input>` hold a date, several dates, or a date and a time. */
@Directive({
    selector: 'input[datepickerInput]',
    exportAs: 'datepickerInput',
    providers: [
        { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => DatepickerInput), multi: true },
        { provide: NG_VALIDATORS, useExisting: forwardRef(() => DatepickerInput), multi: true }
    ],
    host: {
        autocomplete: 'off',
        // A text box takes no `aria-expanded`: the toggle says whether the dialog is open.
        'aria-haspopup': 'dialog',
        '(input)': '_onInputEvent()',
        '(change)': '_onChangeEvent()',
        '(focus)': '_onFocusEvent()',
        '(blur)': '_onBlurEvent()',
        '(keydown)': '_onKeydown($event)'
    }
})
export class DatepickerInput extends DateInputBase<DatepickerValue> implements DatepickerInputRef {
    private readonly _field = injectFieldContext();
    private readonly _config = injectDatepickerConfig();
    private readonly _labels = injectDatepickerLabels();
    /** A canvas context for measuring dates, made on first use. */
    private _ruler: CanvasRenderingContext2D | null = null;
    private readonly _fieldPicker = injectFieldDatepicker();

    /** The picker the input opens. Unset or empty, its field's. */
    readonly datepicker = input<DatepickerHost | '' | undefined>(undefined, {
        alias: 'datepickerInput'
    });

    /** What the input holds: one date, or several. A range is a `durusu-date-range-input`. */
    readonly selectionInput = input('single', {
        transform: valueOr<'single' | 'multiple'>('single'),
        // eslint-disable-next-line @angular-eslint/no-input-rename
        alias: 'selectionMode'
    });

    /** Whether the input holds a date and a time. */
    readonly withTime = input(false, { transform: booleanAttribute });

    /** Earliest day allowed: a plain date, or a `Date`'s day. */
    // eslint-disable-next-line @angular-eslint/no-input-rename
    readonly minInput = input<PlainDate | Date | null | undefined>(null, { alias: 'min' });

    /** Latest day allowed, or a signal form's `max` rule. */
    // eslint-disable-next-line @angular-eslint/no-input-rename
    readonly maxInput = input<PlainDate | Date | null | undefined>(null, { alias: 'max' });

    /** Earliest day allowed, as a plain date. */
    readonly min = computed(() => toPlainDate(this.minInput()));

    /** Latest day allowed, as a plain date. */
    readonly max = computed(() => toPlainDate(this.maxInput()));

    /** Function that says which days are allowed within the limits, such as weekdays. */
    readonly dateFilter = input<CalendarDateFilter | null>(null);

    /** Token format days are typed and shown in. Defaults to the locale's. */
    readonly dateFormat = input<string | undefined>(undefined);

    /** Text between several days, as they are shown and typed. Defaults to `', '`. */
    readonly separator = input(', ', { transform: valueOr(', ') });

    /** Whether the input is disabled, by its form or by `durusuInput`'s `disabled`. */
    readonly disabled = computed(() => this._formDisabled() || !!this._textInput?.disabled());

    /**
     * The picker the input opens: the one named, or its field's.
     * @docs-private
     */
    readonly _picker = computed<DatepickerHost | null>(
        () => this.datepicker() || this._fieldPicker()
    );

    /** Implemented as part of `DatepickerInputRef`. */
    readonly selectionMode = computed<CalendarSelectionMode>(() => this.selectionInput());

    private readonly _type = computed<DateInputType>(() =>
        this.withTime() ? 'date-time' : this.selectionInput()
    );

    /** Whether the input can be measured: on the server it has no layout. */
    private readonly _laidOut = inject(Platform).isBrowser;

    constructor() {
        super();
        registerWithPicker(this, this._picker);
        // An input that starts to hold a time, or several dates, reads what it holds again.
        let held: DateInputType | undefined;
        effect(() => {
            const type = this._type();
            const changed = held !== undefined && held !== type;
            held = type;
            if (changed) untracked(() => this._reread());
        });
        // How many dates fit follows the width of the input, which it gets as it is laid out.
        const resizes = inject(SharedResizeObserver);
        effect(onCleanup => {
            if (this._type() !== 'multiple') return;
            onCleanup(
                resizes.observe(this._element, () => {
                    if (!this._hasFocus()) this._writeText();
                })
            );
        });
    }

    protected _constraints(): DateConstraints {
        return { min: this.min(), max: this.max(), filter: this.dateFilter() };
    }

    protected _dateFormat(): string | undefined {
        return this.dateFormat();
    }

    /** Values that rewrite the text when they change. */
    protected override _textForm(): unknown {
        return [this.dateFormat(), this._type(), this.separator(), this._timeFormat()];
    }

    protected _parseText(text: string): DatepickerValue | null {
        switch (this._type()) {
            case 'multiple':
                return this._parseDays(text);
            case 'date-time':
                return this._parseDateTime(text);
            default:
                return this._parseDay(text);
        }
    }

    protected _formatValue(value: DatepickerValue): string {
        if (Array.isArray(value)) {
            return value.map((day: PlainDate) => this._formatDay(day)).join(this.separator());
        }
        const split = splitPlainDateTime(value);
        if (split)
            return `${this._formatDay(split.date)} ${this._locale.format(split.time, this._timeFormat())}`;
        return this._formatDay(value as PlainDate);
    }

    protected _deserialize(value: unknown): DatepickerValue | null {
        // One value stands for several of itself, and the first of several for one.
        const values: readonly unknown[] = Array.isArray(value) ? value : [value];
        switch (this._type()) {
            case 'multiple':
                return isEmptyFormValue(value) ? [] : everyDay(values.map(toPlainDate));
            case 'date-time':
                return toPlainDateTime(values[0], this._seconds());
            default:
                return toPlainDate(values[0]);
        }
    }

    protected _limited(value: DatepickerValue): readonly PlainDate[] {
        if (Array.isArray(value)) return value;
        const split = splitPlainDateTime(value);
        return [split ? split.date : (value as PlainDate)];
    }

    /** @docs-private */
    calendarValue(): CalendarValue {
        const value = this.date();
        if (value === null) return this._type() === 'multiple' ? [] : null;
        if (Array.isArray(value)) return value;
        return splitPlainDateTime(value)?.date ?? (value as PlainDate);
    }

    /** @docs-private */
    timeValue(): PlainTime | null {
        return splitPlainDateTime(this.date())?.time ?? null;
    }

    /** @docs-private */
    startValue(): PlainDate | null {
        const value = this.calendarValue();
        if (Array.isArray(value)) return value[0] ?? null;
        return typeof value === 'string' ? value : null;
    }

    /** @docs-private */
    write(value: CalendarValue, time: PlainTime | null): void {
        let next: DatepickerValue | null;
        switch (this._type()) {
            case 'multiple':
                next = Array.isArray(value) ? everyDay(value) : [];
                break;
            case 'date-time':
                next =
                    typeof value === 'string'
                        ? plainDateTime(value, time ?? (this._seconds() ? '00:00:00' : '00:00'))
                        : null;
                break;
            default:
                next = typeof value === 'string' ? value : null;
        }
        this._pick(next);
    }

    /** @docs-private */
    origin(): HTMLElement {
        return this._field?.box() ?? this._element;
    }

    /** Writes the text. At rest, dates that don't fit show as "+n more". */
    protected override _writeText(): void {
        super._writeText();
        const element = this._element;
        const value = this.date();
        // Text that does not read as dates is left for the user to correct.
        if (
            this._hasFocus() ||
            !Array.isArray(value) ||
            value.length < 2 ||
            element.value !== this._formatValue(value)
        ) {
            element.removeAttribute('title');
            return;
        }
        const full = element.value;
        const summary = this._summary(value);
        if (summary === full) {
            element.removeAttribute('title');
            return;
        }
        element.value = summary;
        element.title = full;
    }

    /** The dates that fit in the input and, if any do not, "+n more" after them. */
    private _summary(days: readonly PlainDate[]): string {
        const element = this._element;
        const all = days.map(day => this._formatDay(day));
        // Nothing can be measured when not laid out, so every date stays.
        if (!this._laidOut || element.clientWidth === 0) return all.join(this.separator());
        this._ruler ??= element.ownerDocument.createElement('canvas').getContext('2d');
        const ruler = this._ruler;
        if (!ruler) return all.join(this.separator());
        const style = getComputedStyle(element);
        ruler.font = style.font;
        const spacing = parseFloat(style.letterSpacing) || 0;
        const width = (text: string) => ruler.measureText(text).width + spacing * text.length;
        const room =
            element.clientWidth -
            (parseFloat(style.paddingInlineStart) || 0) -
            (parseFloat(style.paddingInlineEnd) || 0);
        const text = (count: number) =>
            all.slice(0, count).join(this.separator()) +
            (count < all.length ? ` ${this._labels.more(all.length - count)}` : '');
        let shown = all.length;
        while (shown > 1 && width(text(shown)) > room) shown--;
        return text(shown);
    }

    /**
     * Focus shows every date, to edit.
     * @docs-private
     */
    protected _onFocusEvent(): void {
        this._writeText();
    }

    /**
     * A host listener's `$event` is the base `Event`.
     * @docs-private
     */
    protected _onKeydown(event: Event): void {
        onPickerKeydown(event as KeyboardEvent, this._picker());
    }

    /** How a time is written: on the picker's clock and with its seconds, else the config's. */
    private _timeFormat(): Intl.DateTimeFormatOptions {
        return (
            this._picker()?._timeFormat() ??
            timeFormatOptions(this._config.clock, this._config.showSeconds, this._locale.locale())
        );
    }

    private _seconds(): boolean {
        return this._picker()?._showSeconds() ?? this._config.showSeconds;
    }

    /** Reads several days, split by the separator: none for no text, `null` when any is no day. */
    private _parseDays(text: string): readonly PlainDate[] | null {
        const separator = this.separator().trim() || ',';
        const typed = text.split(separator).filter(each => each.trim());
        return everyDay(typed.map(each => this._parseDay(each)));
    }

    /** Reads a day and a time separated by a space. A day alone keeps its time, or midnight. */
    private _parseDateTime(text: string): PlainDateTime | null {
        const words = text.trim().split(/\s+/).filter(Boolean);
        if (!words.length) return null;
        const seconds = this._seconds();
        for (let split = words.length - 1; split >= 1; split--) {
            const day = this._parseDay(words.slice(0, split).join(' ').replace(/,$/, ''));
            const time = day
                ? parsePlainTime(words.slice(split).join(' '), this._locale, seconds)
                : null;
            if (day && time) return plainDateTime(day, time);
        }
        const day = this._parseDay(words.join(' '));
        if (!day) return null;
        return plainDateTime(day, this.timeValue() ?? (seconds ? '00:00:00' : '00:00'));
    }
}

/** Sorts days, each once. Returns `null` when any of them is no day. */
function everyDay(days: readonly (PlainDate | null)[]): readonly PlainDate[] | null {
    const read = days.filter((day): day is PlainDate => day !== null);
    return read.length === days.length ? [...new Set(read)].sort() : null;
}
