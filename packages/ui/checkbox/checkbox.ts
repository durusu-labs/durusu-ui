import {
    afterNextRender,
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    afterRenderEffect,
    effect,
    ElementRef,
    forwardRef,
    HostAttributeToken,
    inject,
    input,
    isDevMode,
    model,
    numberAttribute,
    output,
    signal,
    untracked,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import {
    AbstractControl,
    ControlValueAccessor,
    NG_VALIDATORS,
    NG_VALUE_ACCESSOR,
    ValidationErrors,
    Validator
} from '@angular/forms';
import { IdGenerator } from '@durusu/base/a11y';
import { controlForm, ShowErrors } from '@durusu/base/forms';
import { optionalBooleanAttribute, devWarning, valueOr, finiteNumberOr } from '@durusu/base/utils';
import { connectToField, joinIds } from '@durusu/ui/field';
import { classMap } from '@durusu/ui/common';
import { injectCheckboxConfig } from './checkbox-config';
import { unnamedCheckboxWarning } from './checkbox-errors';
import { CheckboxChange, CheckboxClickAction, CheckboxLabelPosition } from './checkbox-types';

/** Marks that no form value has been written yet, as distinct from `undefined`. */
const NO_FORM_VALUE = Symbol('no form value');

/** Component that turns an option on or off, with an indeterminate state. */
@Component({
    selector: 'durusu-checkbox',
    exportAs: 'durusuCheckbox',
    templateUrl: './checkbox.html',
    styleUrl: './checkbox.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        '[class]': '_hostClasses()',
        '[id]': '_id()',
        // The input carries these, so the host doesn't name it twice.
        '[attr.tabindex]': 'null',
        '[attr.name]': 'null',
        '[attr.aria-label]': 'null',
        '[attr.aria-labelledby]': 'null',
        '[attr.aria-describedby]': 'null',
        '[attr.aria-controls]': 'null',
        '[attr.aria-expanded]': 'null',
        '[attr.aria-owns]': 'null'
    },
    providers: [
        { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => Checkbox), multi: true },
        { provide: NG_VALIDATORS, useExisting: forwardRef(() => Checkbox), multi: true }
    ]
})
export class Checkbox implements ControlValueAccessor, Validator {
    private readonly _config = injectCheckboxConfig();

    private readonly _input = viewChild.required<ElementRef<HTMLInputElement>>('input');

    private readonly _label = viewChild.required<ElementRef<HTMLLabelElement>>('label');

    private readonly _generatedId = inject(IdGenerator).nextId('duc-checkbox');

    /** Unique ID of the checkbox; the input's is this plus `-input`. Generated when unset. */
    readonly id = input<string | null | undefined>(this._generatedId);

    /** Name of the input. */
    readonly name = input<string | undefined>(undefined);

    /** `value` attribute of the input, for native form submission. */
    readonly value = input<string | undefined>(undefined);

    /** Tab index of the input; a static `tabindex` on the host is the default. */
    readonly tabIndex = input(
        numberAttribute(inject(new HostAttributeToken('tabindex'), { optional: true }), 0),
        {
            transform: finiteNumberOr(0)
        }
    );

    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    readonly ariaLabelledby = input<string | undefined>(undefined, { alias: 'aria-labelledby' });

    readonly ariaDescribedby = input<string | undefined>(undefined, { alias: 'aria-describedby' });

    /** ID of the region this checkbox shows or hides. */
    readonly ariaControls = input<string | undefined>(undefined, { alias: 'aria-controls' });

    /** Whether the controlled region is shown. */
    readonly ariaExpanded = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        {
            alias: 'aria-expanded',
            transform: optionalBooleanAttribute
        }
    );

    readonly ariaOwns = input<string | undefined>(undefined, { alias: 'aria-owns' });

    /** Whether the checkbox is checked. Supports two-way binding. */
    readonly checked = model(false);

    /** Whether the checkbox shows a dash. User toggles clear it. Supports two-way binding. */
    readonly indeterminate = model(false);

    /** `checked` and `indeterminate` as booleans, since models take no transform. */
    protected readonly _checked = computed(() => booleanAttribute(this.checked()));

    protected readonly _indeterminate = computed(() => booleanAttribute(this.indeterminate()));

    readonly disabled = input(false, { transform: booleanAttribute });

    /** Whether a disabled checkbox stays focusable. Defaults to the config's value. */
    readonly disabledInteractive = input(this._config.disabledInteractive, {
        transform: booleanAttribute
    });

    /** Whether the checkbox must be checked. */
    readonly required = input(false, { transform: booleanAttribute });

    readonly labelPosition = input('after', { transform: valueOr<CheckboxLabelPosition>('after') });

    /** Behaviour of a click or Space. Defaults to the config's value. */
    readonly clickAction = input(this._config.clickAction, {
        transform: valueOr<CheckboxClickAction>(this._config.clickAction)
    });

    /** When an invalid checkbox shows its errors. Defaults to the forms config's value. */
    readonly showErrors = input<ShowErrors>();

    /** Overrides whether the invalid state shows. */
    readonly errorStateInput = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        {
            // `errorState` is the resolved state, so the input takes another name.
            // eslint-disable-next-line @angular-eslint/no-input-rename
            alias: 'errorState',
            transform: optionalBooleanAttribute
        }
    );

    /** Form value when checked. */
    readonly trueValue = input<unknown>(true);

    /** Form value when unchecked. */
    readonly falseValue = input<unknown>(false);

    /** Emits when the user checks or unchecks the box. Replaces the input's native `change`. */
    // eslint-disable-next-line @angular-eslint/no-output-native
    readonly change = output<CheckboxChange>();

    /** Emits when the user activates an enabled box, whether or not it then changes. */
    readonly toggleChange = output<void>();

    /** Form control state merged with the inputs. */
    private readonly _form = controlForm({
        showErrors: this.showErrors,
        errorState: this.errorStateInput,
        required: this.required,
        disabled: this.disabled
    });

    /** Whether the checkbox shows as invalid. */
    readonly errorState = this._form.errorState;

    /** Whether the checkbox is required, by the input or the form. */
    protected readonly _required = this._form.required;

    /** Whether the checkbox is disabled, by the input or the form. */
    protected readonly _disabled = computed(() => this._form.disabled() || this._formDisabled());

    /** Whether the input is natively disabled; interactive disabled boxes use `aria-disabled`. */
    protected readonly _inputDisabled = computed(
        () => this._disabled() && !this.disabledInteractive()
    );

    protected readonly _ariaDisabled = computed(
        () => this._disabled() && this.disabledInteractive()
    );

    protected readonly _id = computed(() => this.id() || this._generatedId);

    protected readonly _inputId = computed(() => `${this._id()}-input`);

    /** Field around the checkbox, if any. */
    private readonly _field = connectToField({
        id: this._inputId,
        labelable: true,
        disabled: this._disabled,
        required: this._required,
        errorState: this.errorState,
        errors: this._form.binding.errors,
        focus: () => {
            this.focus();
        }
    });

    /** IDs of the checkbox's own descriptions, then the field's hints or errors. */
    protected readonly _describedBy = computed(() =>
        joinIds(this.ariaDescribedby(), this._field?.describedBy())
    );

    protected readonly _hostClasses = computed(() => {
        const disabled = this._disabled();
        return classMap({
            block: 'duc-checkbox',
            modifiers: [
                this._checked() && 'checked',
                this._indeterminate() && 'indeterminate',
                disabled && 'disabled',
                disabled && this.disabledInteractive() && 'disabled-interactive',
                this.errorState() && 'invalid',
                this.labelPosition() === 'before' && 'label-before'
            ]
        });
    });

    /** Disabled state from `setDisabledState`. */
    private readonly _formDisabled = signal(false);

    /** Last form value, so `checked` follows a later change of `trueValue`. */
    private readonly _formValue = signal<unknown>(NO_FORM_VALUE);

    /** Whether a label click is in flight; the input's next click is the passed-on one. */
    private _labelClickPending = false;

    private _onChange: (value: unknown) => void = () => undefined;
    private _onTouched: () => void = () => undefined;
    private _onValidatorChange: () => void = () => undefined;

    constructor() {
        // `indeterminate` has no attribute, so it's set after render in the browser only.
        afterRenderEffect({
            write: () => {
                this._input().nativeElement.indeterminate = this._indeterminate();
            }
        });

        if (isDevMode()) {
            // After render, once the label and name bindings have landed.
            afterNextRender(() => {
                const input = this._input().nativeElement;
                const label = this._label().nativeElement.textContent.trim();
                if (
                    !label &&
                    !input.hasAttribute('aria-label') &&
                    !input.hasAttribute('aria-labelledby') &&
                    !this._field?.labelId()
                ) {
                    devWarning(unnamedCheckboxWarning());
                }
            });
        }

        // Revalidates when `required` or `trueValue` changes, skipping the first run.
        let wasRequired: boolean | undefined;
        effect(() => {
            const required = this.required();
            this.trueValue();
            const changed = wasRequired !== undefined && required !== wasRequired;
            const first = wasRequired === undefined;
            wasRequired = required;
            if (!first && (required || changed)) {
                untracked(() => {
                    this._onValidatorChange();
                });
            }
        });

        // Re-derives `checked` from the form value when `trueValue` changes.
        effect(() => {
            const trueValue = this.trueValue();
            untracked(() => {
                const value = this._formValue();
                if (value !== NO_FORM_VALUE) this.checked.set(value === trueValue);
            });
        });
    }

    /** Focuses the checkbox. */
    focus(options?: FocusOptions): void {
        this._input().nativeElement.focus(options);
    }

    /** Toggles the checkbox; indeterminate becomes checked. Updates the form without `change`. */
    toggle(): void {
        this._commit(this._indeterminate() || !this._checked());
    }

    /** Sets the checked state from the form. */
    writeValue(value: unknown): void {
        this._formValue.set(value);
        this.checked.set(value === this.trueValue());
    }

    registerOnChange(callback: (value: unknown) => void): void {
        this._onChange = callback;
    }

    registerOnTouched(callback: () => void): void {
        this._onTouched = callback;
    }

    setDisabledState(isDisabled: boolean): void {
        this._formDisabled.set(isDisabled);
    }

    validate(control: AbstractControl): ValidationErrors | null {
        return this.required() && control.value !== this.trueValue() ? { required: true } : null;
    }

    registerOnValidatorChange(callback: () => void): void {
        this._onValidatorChange = callback;
    }

    /** Handles a click or Space, emitting `change` in place of the native event. */
    protected _onInputChange(event: Event): void {
        event.stopPropagation();
        const input = this._input().nativeElement;
        // Disabled or `noop`: restore what the checkbox holds after the browser flipped the input.
        // Restoring after dispatch, not cancelling, keeps changes the owner made in listeners.
        if (this._disabled()) {
            this._syncInput(input);
            return;
        }
        this.toggleChange.emit();
        if (this.clickAction() === 'noop') {
            this._syncInput(input);
            return;
        }
        // From indeterminate, a click checks rather than toggling the stale `checked`.
        const checked = this._indeterminate() || input.checked;
        const value = this._commit(checked);
        this.change.emit({ source: this, checked, value });
        // After the listeners, which may have set `checked` back.
        this._syncInput(input);
    }

    /** Marks a label click, so the click the browser passes on to the input is stopped. */
    protected _onLabelClick(): void {
        if (this._labelClickPending) return;
        this._labelClickPending = true;
        setTimeout(() => (this._labelClickPending = false));
    }

    /** Stops the native `input` event of a click the checkbox doesn't act on. */
    protected _onNativeInput(event: Event): void {
        if (this._disabled() || this.clickAction() === 'noop') event.stopPropagation();
    }

    /** Stops the input's click when a label passed it on. */
    protected _onInputClick(event: Event): void {
        if (!this._labelClickPending) return;
        this._labelClickPending = false;
        event.stopPropagation();
    }

    /** Deferred, since blur can fire during change detection as the input becomes disabled. */
    protected _onBlur(): void {
        queueMicrotask(() => {
            this._onTouched();
        });
    }

    /** Sets the state, clears indeterminate and notifies the form. Returns the form value. */
    private _commit(checked: boolean): unknown {
        this.checked.set(checked);
        this.indeterminate.set(false);
        const value = checked ? this.trueValue() : this.falseValue();
        if (this._formValue() !== NO_FORM_VALUE) this._formValue.set(value);
        this._onChange(value);
        return value;
    }

    /** Restores the input's state by hand, since the bindings only write on change. */
    private _syncInput(input: HTMLInputElement): void {
        input.checked = this._checked();
        input.indeterminate = this._indeterminate();
    }
}
