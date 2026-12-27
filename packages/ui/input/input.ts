import {
    afterEveryRender,
    booleanAttribute,
    computed,
    Directive,
    ElementRef,
    inject,
    input,
    InputSignalWithTransform,
    isDevMode,
    signal
} from '@angular/core';
import { IdGenerator, LiveAnnouncer } from '@durusu/base/a11y';
import { FormBinding, ShowErrors } from '@durusu/base/forms';
import { optionalBooleanAttribute, StylesRegistry } from '@durusu/base/utils';
import { classMap, Size } from '@durusu/ui/common';
import {
    BoxedFieldControl,
    connectToField,
    FieldCharacterCount,
    FieldContext,
    joinIds
} from '@durusu/ui/field';
import { connectToInputGroup, InputGroupContext } from '@durusu/ui/input-group';
import { injectInputConfig } from './input-config';
import { unsupportedTypeError } from './input-errors';
import { _InputStylesLoader } from './input-styles-loader';

/** Input types that draw their own face, such as a date's, so are never empty. */
const ALWAYS_FILLED_TYPES = new Set(['date', 'datetime-local', 'month', 'time', 'week', 'color']);

/** Input types that aren't text fields. */
const UNSUPPORTED_TYPES = new Set([
    'button',
    'checkbox',
    'file',
    'hidden',
    'image',
    'radio',
    'range',
    'reset',
    'submit'
]);

/** Directive that makes a native `<input>` or `<textarea>` a field's control. */
@Directive({
    selector: 'input[durusuInput], textarea[durusuInput]',
    exportAs: 'durusuInput',
    host: {
        '[class]': '_hostClasses()',
        '[id]': 'id()',
        // A server sends these too. A form may write them as well, so each render checks them.
        '[disabled]': '_nativelyDisabled()',
        '[readOnly]': '_nativelyReadonly()',
        '[attr.aria-invalid]': 'errorState() || null',
        '[attr.aria-describedby]': '_describedBy()',
        // A required validator doesn't add the `required` attribute, so it's announced here.
        '[attr.aria-required]': '_requiredByForm() || null',
        '[attr.aria-disabled]': '_disabledInteractively() || null',
        '(focus)': '_focused.set(true)',
        '(blur)': '_onBlur()',
        '(input)': '_sync()'
    }
})
export class TextInput implements BoxedFieldControl {
    private readonly _config = injectInputConfig();
    private readonly _field: FieldContext | null;
    private readonly _group: InputGroupContext | null;

    /** The native element. */
    readonly element =
        inject<ElementRef<HTMLInputElement | HTMLTextAreaElement>>(ElementRef).nativeElement;

    private readonly _announcer = inject(LiveAnnouncer);
    private readonly _generatedId = inject(IdGenerator).nextId('duc-input');

    /** ID of the element. Generated when not given. */
    readonly id: InputSignalWithTransform<string, string | null | undefined> = input(
        this._generatedId,
        { transform: (id: string | null | undefined) => id || this._generatedId }
    );

    /** IDs of the input's own descriptions, read before the field's hints or errors. */
    readonly ariaDescribedby = input<string | undefined>(undefined, {
        alias: 'aria-describedby'
    });

    /** Whether the input is disabled when no form says so. The directive owns the property. */
    // eslint-disable-next-line @angular-eslint/no-input-rename
    readonly disabledInput = input(false, { alias: 'disabled', transform: booleanAttribute });

    /** Whether the input is read-only. The directive owns the element's `readonly` property. */
    // eslint-disable-next-line @angular-eslint/no-input-rename
    readonly readonlyInput = input(false, { alias: 'readonly', transform: booleanAttribute });

    /** Whether a disabled input stays focusable. Defaults to the config's value. */
    readonly disabledInteractive = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        {
            transform: optionalBooleanAttribute
        }
    );

    /** When an invalid input shows its errors. Defaults to the config's value. */
    readonly showErrors = input<ShowErrors>();

    /** Whether the field shows the input's character count. Defaults to `false`. */
    readonly showCounter = input(false, { transform: booleanAttribute });

    /** Form bound to the input, whichever kind it is. */
    private readonly _form = new FormBinding(
        this.element,
        () => this.showErrors() ?? this._config.showErrors,
        // A form can write the element outside a render, such as on `setValue()`.
        () => {
            this._sync();
        }
    );

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly boxed = true;

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly boxElement = this.element;

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly labelable = true;

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly controlType = this.element.nodeName.toLowerCase();

    /**
     * Whether the element has focus.
     * @docs-private
     */
    readonly _focused = signal(false);

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly focused = this._focused.asReadonly();

    /** The element's state: as the template wrote it, then read after each render and input,
     * since forms and scripts change it.
     */
    private readonly _value = signal(this.element.value);
    private readonly _type = signal(this.element.type);
    private readonly _nativeRequired = signal(this.element.required);
    private readonly _maxLength = signal(this.element.maxLength);
    private readonly _badInput = signal(false);
    /** A number's value and bounds, each `NaN` when unset. */
    private readonly _range = signal(readRange(this.element), {
        equal: (a, b) => same(a.value, b.value) && same(a.min, b.min) && same(a.max, b.max)
    });

    /** Whether the element has been read after a render. Never on a server. */
    private readonly _elementRead = signal(false);

    /** Whether the form has a value that the element may not show yet. */
    private readonly _modelFilled = computed(() => {
        if (this._elementRead()) return false;
        const value = this._form.value();
        return value !== null && value !== undefined && value !== '';
    });

    /** The input's current `type`, such as `'password'` or `'text'`. */
    readonly type = this._type.asReadonly();

    /** Whether the input has nothing to show, including no partly typed number. */
    readonly empty = computed(
        () =>
            !this._value() &&
            !this._modelFilled() &&
            !this._badInput() &&
            !ALWAYS_FILLED_TYPES.has(this._type())
    );

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly disabled = computed(() => this._form.disabled() ?? this.disabledInput());

    /** Whether a disabled input is kept focusable. */
    private readonly _keptInteractive = computed(
        () => this.disabledInteractive() ?? this._config.disabledInteractive
    );

    /** Whether the input is disabled and kept focusable. */
    protected readonly _disabledInteractively = computed(
        () => this.disabled() && this._keptInteractive()
    );

    /** Whether the element is `disabled`. One kept focusable is read-only instead. */
    protected readonly _nativelyDisabled = computed(
        () => this.disabled() && !this._keptInteractive()
    );

    /** Whether the element is `readonly`. */
    protected readonly _nativelyReadonly = computed(
        () => this._disabledInteractively() || this.readonlyInput() || this._form.readonly()
    );

    /**
     * Implemented as part of `BoxedFieldControl`. A focusable disabled input looks disabled.
     * @docs-private
     */
    readonly readonly = computed(
        () => !this.disabled() && (this.readonlyInput() || this._form.readonly())
    );

    /** Whether a validator, rather than the `required` attribute, makes the input required. */
    protected readonly _requiredByForm = computed(
        () => !this._nativeRequired() && this._form.required()
    );

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly required = computed(() => this._nativeRequired() || this._form.required());

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly errorState = computed(
        // A disabled input validates nothing, whatever its form still says.
        () => !this.disabled() && this._form.errorState()
    );

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly errors = this._form.errors;

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly characterCount = computed<FieldCharacterCount | null>(() => {
        if (!this.showCounter()) return null;
        const max = this._maxLength();
        return { length: this._value().length, max: max >= 0 ? max : null };
    });

    /** The input's own descriptions, followed by those of the field round it or its group. */
    protected readonly _describedBy = computed(() =>
        joinIds(this.ariaDescribedby(), this._field?.describedBy(), this._group?.describedBy())
    );

    /** Whether an input group round the input draws its box. Otherwise the input draws its own. */
    private readonly _grouped: boolean;

    /**
     * Size of the input's own box: its field's, or else the config's.
     * @docs-private
     */
    readonly size = computed<Size>(() => this._field?.size() ?? this._config.size);

    /** Classes of the host, which say who draws its box. */
    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-input',
            modifiers: [this._grouped ? 'bare' : 'boxed', !this._grouped && this.size()]
        })
    );

    /** Whether to restore focus once enabled, after a form natively disabled a focused input. */
    private _refocus = false;

    constructor() {
        // A group round the input draws its box and answers to the field for it.
        this._group = connectToInputGroup(this);
        this._field = this._group ? null : connectToField(this);
        this._grouped = !!this._group;
        inject(StylesRegistry).register(_InputStylesLoader);
        afterEveryRender({
            write: () => {
                this._applyDisabled();
            },
            read: () => {
                this._sync();
            }
        });

        if (isDevMode() && UNSUPPORTED_TYPES.has(this.element.type)) {
            throw unsupportedTypeError(this.element.type);
        }
    }

    /**
     * Focuses the input.
     * @param options How the browser focuses it, such as `{ preventScroll: true }`.
     */
    focus(options?: FocusOptions): void {
        this.element.focus(options);
    }

    /** Whether a number input can be raised: not disabled, read-only or at its `max`. */
    readonly canStepUp = computed(() => {
        const { value, max } = this._range();
        return this._steps() && !(value >= max);
    });

    /** Whether a number input can be lowered: not disabled, read-only or at its `min`. */
    readonly canStepDown = computed(() => {
        const { value, min } = this._range();
        return this._steps() && !(value <= min);
    });

    /** Whether the input is a number that the user may change. */
    private readonly _steps = computed(
        () => this._type() === 'number' && !this.disabled() && !this.readonly()
    );

    /** Empties and focuses the input, notifying its form, unless disabled or read-only. */
    clear(): void {
        if (this.disabled() || this.readonly()) return;
        this._write('');
        this.focus();
    }

    /**
     * Raises a number input by its `step`, notifying its form.
     * @param steps Number of steps. Defaults to 1.
     */
    stepUp(steps = 1): void {
        this._step(steps);
    }

    /**
     * Lowers a number input by its `step`, notifying its form.
     * @param steps Number of steps. Defaults to 1.
     */
    stepDown(steps = 1): void {
        this._step(-steps);
    }

    /**
     * Sets the element's `type`, such as `'text'` for a shown password.
     * @docs-private
     */
    _setType(type: string): void {
        if (this.element instanceof HTMLInputElement) this.element.type = type;
        this._sync();
    }

    /** Handles the element losing focus. */
    protected _onBlur(): void {
        // A form natively disabled the input while focused, so focus returns once it's enabled.
        if (this.element.disabled && this._keptInteractive()) {
            this._refocus = true;
            return;
        }
        this._focused.set(false);
    }

    /** Steps a number input, as its native spinner would. */
    private _step(steps: number): void {
        const element = this.element;
        if (!(element instanceof HTMLInputElement) || this.disabled() || this.readonly()) return;
        try {
            if (steps > 0) element.stepUp(steps);
            else element.stepDown(-steps);
        } catch {
            // Not a type that steps.
            return;
        }
        this._write(element.value);
        // A button stepped it, so focus is elsewhere and nothing reads the new value.
        if (element.ownerDocument.activeElement !== element) {
            void this._announcer.announce(element.value);
        }
    }

    /** Writes the element's value and notifies its form, as typing would. */
    private _write(value: string): void {
        this.element.value = value;
        this.element.dispatchEvent(new Event('input', { bubbles: true }));
        this.element.dispatchEvent(new Event('change', { bubbles: true }));
    }

    /** Sets `disabled` and `readonly` right again after a form's accessor has written them. */
    private _applyDisabled(): void {
        const element = this.element;
        const disabled = this._nativelyDisabled();
        const readonly = this._nativelyReadonly();
        if (element.disabled !== disabled) element.disabled = disabled;
        if (element.readOnly !== readonly) element.readOnly = readonly;
        // Not every browser sends `blur` to a focused input as it is disabled.
        if (disabled) this._focused.set(false);
        if (this._refocus && !disabled) {
            this._refocus = false;
            element.focus({ preventScroll: true });
        }
    }

    /** Reads the element's state and its form's. */
    protected _sync(): void {
        this._form.sync();
        const element = this.element;
        this._elementRead.set(true);
        this._value.set(element.value);
        this._badInput.set(element.validity.badInput);
        this._type.set(element.type);
        this._nativeRequired.set(element.required);
        this._maxLength.set(element.maxLength);
        this._range.set(readRange(element));
    }
}

/** A number input's value and bounds. */
interface NumberRange {
    readonly value: number;
    readonly min: number;
    readonly max: number;
}

/** Reads a number input's value and bounds, each `NaN` when unset or not a number. */
function readRange(element: HTMLInputElement | HTMLTextAreaElement): NumberRange {
    if (!(element instanceof HTMLInputElement) || element.type !== 'number') {
        return { value: NaN, min: NaN, max: NaN };
    }
    return {
        value: parseFloat(element.value),
        min: parseFloat(element.min),
        max: parseFloat(element.max)
    };
}

/** Whether two numbers are the same, `NaN` included. */
function same(a: number, b: number): boolean {
    return Object.is(a, b);
}
