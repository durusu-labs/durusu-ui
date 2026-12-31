import {
    computed,
    Directive,
    DOCUMENT,
    effect,
    ElementRef,
    inject,
    signal,
    untracked
} from '@angular/core';
import { AbstractControl, ControlValueAccessor, ValidationErrors, Validator } from '@angular/forms';
import { moveFocus } from '@durusu/base/a11y';
import { rootNodeOf } from '@durusu/base/platform';
import { DateLocale } from './date-locale';

/** The limits an input checks its value against, as days or times of day. */
export interface DateTimeConstraints<L> {
    /** Earliest value allowed. */
    readonly min: L | null;
    /** Latest value allowed. */
    readonly max: L | null;
    /** Function that says which values are allowed within the limits, such as weekdays. */
    readonly filter: ((value: L) => boolean) | null;
}

/** The keys of an input's validation errors, such as `datepickerMin`. */
export interface DateTimeErrorKeys {
    /** Key of the error for text that is no value. */
    readonly parse: string;
    /** Key of the error for a value before `min`. */
    readonly min: string;
    /** Key of the error for a value after `max`. */
    readonly max: string;
    /** Key of the error for a value the filter refuses. */
    readonly filter: string;
}

/**
 * Base of every `<input>` holding a date or time: it parses, writes, validates and is the value accessor.
 * `V` is the form's value and `L` the type of its limits.
 * Unreadable text is kept for correcting while the form gets `null` and a parse error.
 * @docs-private
 */
@Directive()
export abstract class DateTimeInputBase<V, L> implements ControlValueAccessor, Validator {
    protected readonly _element = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;
    protected readonly _locale = inject(DateLocale);
    private readonly _document = inject(DOCUMENT);
    private readonly _value = signal<V | null>(null);

    /** What the value was read from: the form's own value, or what was typed or picked. */
    private _source: unknown = null;

    /** The value, or `null` when the input is empty or holds text that is no value. */
    protected readonly _current = this._value.asReadonly();

    /** Whether the input holds text that is no value. */
    private readonly _unparsed = signal(false);

    /** Whether the form has disabled the input. */
    protected readonly _formDisabled = signal(false);

    private _onChange: (value: V | null) => void = () => undefined;
    private _onTouched: () => void = () => undefined;
    private _onValidatorChange: () => void = () => undefined;

    /** The keys of the input's validation errors. */
    protected abstract readonly _errorKeys: DateTimeErrorKeys;

    /** Gets the limits, from the input's own inputs or from its group's. */
    protected abstract _constraints(): DateTimeConstraints<L>;

    /** Reads typed text as a value. Returns `null` for text that is no value. */
    protected abstract _parseText(text: string): V | null;

    /** Writes a value as the input shows it. */
    protected abstract _formatValue(value: V): string;

    /** Reads a value the form writes, as a server sends it or as a `Date`. */
    protected abstract _deserialize(value: unknown): V | null;

    /** Gets what in a value the limits apply to, such as each date of several. */
    protected abstract _limited(value: V): readonly L[];

    /** Compares two limits. Returns a negative number, zero or a positive number. */
    protected abstract _compare(first: L, second: L): number;

    /** Gets what the text depends on beyond the locale, such as a token format, read reactively. */
    protected _textForm(): unknown {
        return undefined;
    }

    /** Whether something else, such as a range group, applies the form's disabled state. */
    protected _disabledAppliedElsewhere(): boolean {
        return false;
    }

    // Optional hooks, called only when a subclass declares them.

    /** Gets errors beyond the limits, such as a range's ends out of order. */
    protected _extraErrors?(value: V): ValidationErrors | null;

    /** Runs after a keystroke has been read. */
    protected _afterInput?(value: V | null): void;

    /** Runs after the text is written. */
    protected _afterText?(): void;

    /** The limits as one signal, so a change revalidates. */
    private readonly _limits = computed(() => this._constraints());

    constructor() {
        // Revalidates when the limits change, not when they are first read:
        // the form validated the first ones itself, and asking again would
        // emit valueChanges before any input.
        let limitsRead = false;
        effect(() => {
            this._limits();
            if (!limitsRead) {
                limitsRead = true;
                return;
            }
            untracked(() => this._onValidatorChange());
        });

        // Rewrites the text when the locale or format changes, unless the user is typing.
        effect(() => {
            this._locale.locale();
            this._textForm();
            untracked(() => {
                if (!this._hasFocus()) this._writeText();
            });
        });
    }

    /**
     * Implemented as part of `ControlValueAccessor`.
     * @docs-private
     */
    writeValue(value: unknown): void {
        this._source = value;
        this._value.set(this._deserialize(value));
        this._unparsed.set(false);
        this._writeText();
    }

    /**
     * Reads the value again, as when an input starts to hold a time with its date, and gives the
     * form the value in its new shape. Text that is no value is left to correct.
     */
    protected _reread(): void {
        if (this._unparsed() || isEmptyFormValue(this._source)) return;
        const value = this._deserialize(this._source);
        this._value.set(value);
        this._writeText();
        if (value !== null) this._tellForm(value);
    }

    /**
     * Implemented as part of `ControlValueAccessor`.
     * @docs-private
     */
    registerOnChange(callback: (value: V | null) => void): void {
        this._onChange = callback;
    }

    /**
     * Implemented as part of `ControlValueAccessor`.
     * @docs-private
     */
    registerOnTouched(callback: () => void): void {
        this._onTouched = callback;
    }

    /**
     * Implemented as part of `ControlValueAccessor`.
     * @docs-private
     */
    setDisabledState(disabled: boolean): void {
        this._formDisabled.set(disabled);
        if (!this._disabledAppliedElsewhere()) this._element.disabled = disabled;
    }

    /**
     * Implemented as part of `Validator`.
     * @docs-private
     */
    validate(control: AbstractControl): ValidationErrors | null {
        const keys = this._errorKeys;
        if (this._unparsed()) return { [keys.parse]: { text: this._element.value } };
        const value = this._deserialize(control.value);
        // A form value that is no date or time, such as text in another format, is an error too.
        if (value === null) {
            return isEmptyFormValue(control.value)
                ? null
                : { [keys.parse]: { text: String(control.value) } };
        }
        const { min, max, filter } = this._limits();
        for (const limited of this._limited(value)) {
            if (min !== null && this._compare(limited, min) < 0) {
                return { [keys.min]: { min, actual: limited } };
            }
            if (max !== null && this._compare(limited, max) > 0) {
                return { [keys.max]: { max, actual: limited } };
            }
            if (filter && !filter(limited)) return { [keys.filter]: { actual: limited } };
        }
        return this._extraErrors?.(value) ?? null;
    }

    /**
     * Implemented as part of `Validator`.
     * @docs-private
     */
    registerOnValidatorChange(callback: () => void): void {
        this._onValidatorChange = callback;
    }

    /**
     * Asks the form to validate again, as when a range's other end changes.
     * @docs-private
     */
    _revalidate(): void {
        this._onValidatorChange();
    }

    /** Focuses the input. */
    focus(): void {
        this._element.focus();
    }

    /** Focuses the input with the caret after its text. */
    focusAtEnd(): void {
        const element = this._element;
        moveFocus(element);
        const end = element.value.length;
        // Only a text input has a caret to place.
        if (element.selectionStart !== null) element.setSelectionRange(end, end);
    }

    /**
     * Reads the text after a keystroke and tells the form.
     * @docs-private
     */
    protected _onInputEvent(): void {
        const text = this._element.value;
        const value = this._parseText(text);
        this._unparsed.set(text.trim() !== '' && value === null);
        this._value.set(value);
        this._tellForm(value);
        this._afterInput?.(value);
    }

    /**
     * Rewrites the value's text on blur, clearing blank text, and marks the input touched.
     * @docs-private
     */
    protected _onBlurEvent(): void {
        this._writeText();
        this._onTouched();
    }

    /**
     * Sets a value picked in a panel, writes its text and marks the input touched.
     * @docs-private
     */
    _commit(value: V | null): void {
        this._value.set(value);
        this._unparsed.set(false);
        this._writeText();
        this._tellForm(value);
        this._onTouched();
    }

    /** Gives the form a value, which the input's own is then read from. */
    private _tellForm(value: V | null): void {
        this._source = value;
        this._onChange(value);
    }

    /** Whether the input has focus, also inside a shadow root. */
    protected _hasFocus(): boolean {
        const root = rootNodeOf(this._element) as Partial<DocumentOrShadowRoot>;
        return (root.activeElement ?? this._document.activeElement) === this._element;
    }

    /** Writes the value's text into the input, leaving unreadable text alone. */
    protected _writeText(): void {
        if (this._unparsed()) return;
        const value = this._value();
        const text = value !== null ? this._formatValue(value) : '';
        if (this._element.value !== text) this._element.value = text;
        this._afterText?.();
    }
}

/**
 * Whether a form value means no value: `null`, `undefined` or blank text.
 * @docs-private
 */
export function isEmptyFormValue(value: unknown): boolean {
    return value == null || (typeof value === 'string' && value.trim() === '');
}
