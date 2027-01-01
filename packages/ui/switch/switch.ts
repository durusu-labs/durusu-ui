import {
    afterNextRender,
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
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
import { FocusOrigin, focusVia, IdGenerator } from '@durusu/base/a11y';
import { controlForm, ShowErrors } from '@durusu/base/forms';
import { optionalBooleanAttribute, devWarning, valueOr, finiteNumberOr } from '@durusu/base/utils';
import { connectToField, joinIds } from '@durusu/ui/field';
import { classMap } from '@durusu/ui/common';
import { injectSwitchConfig } from './switch-config';
import { unnamedSwitchWarning } from './switch-errors';
import { SwitchChange, SwitchClickAction, SwitchLabelPosition } from './switch-types';

/** Marks that no form value was written yet. */
const NO_FORM_VALUE = Symbol('no form value');

/** Switch that turns a setting on or off with immediate effect. */
@Component({
    selector: 'durusu-switch',
    exportAs: 'durusuSwitch',
    templateUrl: './switch.html',
    styleUrl: './switch.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        '[class]': '_hostClasses()',
        '[id]': '_id()',
        // The button carries these, so the host doesn't name it twice.
        '[attr.tabindex]': 'null',
        '[attr.name]': 'null',
        '[attr.aria-label]': 'null',
        '[attr.aria-labelledby]': 'null',
        '[attr.aria-describedby]': 'null'
    },
    providers: [
        { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => Switch), multi: true },
        { provide: NG_VALIDATORS, useExisting: forwardRef(() => Switch), multi: true }
    ]
})
export class Switch implements ControlValueAccessor, Validator {
    private readonly _config = injectSwitchConfig();

    private readonly _button = viewChild.required<ElementRef<HTMLButtonElement>>('button');

    private readonly _label = viewChild.required<ElementRef<HTMLLabelElement>>('label');

    private readonly _generatedId = inject(IdGenerator).nextId('duc-switch');

    /** Id of the host. The button's is this plus `-button`. */
    readonly id = input<string | null | undefined>(this._generatedId);

    /** Name of the button. */
    readonly name = input<string | null | undefined>(undefined);

    /** Tab index of the button. */
    readonly tabIndex = input(
        numberAttribute(inject(new HostAttributeToken('tabindex'), { optional: true }), 0),
        { transform: finiteNumberOr(0) }
    );

    readonly ariaLabel = input<string | null | undefined>(undefined, { alias: 'aria-label' });

    readonly ariaLabelledby = input<string | null | undefined>(undefined, {
        alias: 'aria-labelledby'
    });

    readonly ariaDescribedby = input<string | null | undefined>(undefined, {
        alias: 'aria-describedby'
    });

    /** Whether the switch is on. */
    readonly checked = model(false);

    /** `checked` as a boolean, since a static attribute arrives as `''`. */
    protected readonly _checked = computed(() => booleanAttribute(this.checked()));

    readonly disabled = input(false, { transform: booleanAttribute });

    /** Whether the switch stays focusable and hoverable when disabled. Defaults to the config's. */
    readonly disabledInteractive = input(this._config.disabledInteractive, {
        transform: booleanAttribute
    });

    /** Whether the switch must be on. */
    readonly required = input(false, { transform: booleanAttribute });

    readonly labelPosition = input('after', { transform: valueOr<SwitchLabelPosition>('after') });

    /** Whether the switch fills the width of its container. */
    readonly fullWidth = input(false, { transform: booleanAttribute });

    /** Action on click, Space or Enter. Defaults to the config's. */
    readonly clickAction = input(this._config.clickAction, {
        transform: valueOr<SwitchClickAction>(this._config.clickAction)
    });

    /** When an invalid switch shows its errors. Defaults to the forms config's. */
    readonly showErrors = input<ShowErrors>();

    /** Whether the switch shows as invalid, overriding the form. */
    readonly errorStateInput = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        {
            // Aliased, since `errorState` is the resolved state.
            // eslint-disable-next-line @angular-eslint/no-input-rename
            alias: 'errorState',
            transform: optionalBooleanAttribute
        }
    );

    /** Form value when on. */
    readonly trueValue = input<unknown>(true);

    /** Form value when off. */
    readonly falseValue = input<unknown>(false);

    /** Emits when the user turns the switch on or off. */
    // eslint-disable-next-line @angular-eslint/no-output-native
    readonly change = output<SwitchChange>();

    /** Emits when the user activates the switch, before it changes. */
    readonly toggleChange = output<void>();

    /** Form state merged with the inputs. */
    private readonly _form = controlForm({
        showErrors: this.showErrors,
        errorState: this.errorStateInput,
        required: this.required,
        disabled: this.disabled
    });

    /** Whether the switch shows as invalid. */
    readonly errorState = this._form.errorState;

    /** Whether the switch is required, by the input or the form. */
    protected readonly _required = this._form.required;

    /** Whether the switch is disabled, by the input or the form. */
    protected readonly _disabled = computed(() => this._form.disabled() || this._formDisabled());

    /** Whether the switch is natively disabled. */
    protected readonly _buttonDisabled = computed(
        () => this._disabled() && !this.disabledInteractive()
    );

    protected readonly _ariaDisabled = computed(
        () => this._disabled() && this.disabledInteractive()
    );

    protected readonly _id = computed(() => this.id() || this._generatedId);

    protected readonly _buttonId = computed(() => `${this._id()}-button`);

    /** Field around the switch, which labels and describes it. */
    private readonly _field = connectToField({
        id: this._buttonId,
        labelable: true,
        disabled: this._disabled,
        required: this._required,
        errorState: this.errorState,
        errors: this._form.binding.errors,
        focus: () => {
            this.focus();
        }
    });

    /** Ids of the descriptions, then the field's hints or errors. */
    protected readonly _describedBy = computed(() =>
        joinIds(this.ariaDescribedby(), this._field?.describedBy())
    );

    protected readonly _hostClasses = computed(() => {
        const disabled = this._disabled();
        return classMap({
            block: 'duc-switch',
            modifiers: [
                this._checked() && 'checked',
                disabled && 'disabled',
                disabled && this.disabledInteractive() && 'disabled-interactive',
                this.errorState() && 'invalid',
                this.labelPosition() === 'before' && 'label-before',
                this.fullWidth() && 'full-width'
            ]
        });
    });

    /** Whether the form disabled the switch. */
    private readonly _formDisabled = signal(false);

    /** Last value written by the form, so `checked` follows a later `trueValue`. */
    private readonly _formValue = signal<unknown>(NO_FORM_VALUE);

    /** Whether a label click is being passed on to the button. */
    private _labelClickPending = false;

    private _onChange: (value: unknown) => void = () => undefined;
    private _onTouched: () => void = () => undefined;
    private _onValidatorChange: () => void = () => undefined;

    constructor() {
        if (isDevMode()) {
            // After render, so the label and name bindings are in place.
            afterNextRender(() => {
                const button = this._button().nativeElement;
                const label = this._label().nativeElement.textContent.trim();
                if (
                    !label &&
                    !button.hasAttribute('aria-label') &&
                    !button.hasAttribute('aria-labelledby') &&
                    !this._field?.labelId()
                ) {
                    devWarning(unnamedSwitchWarning());
                }
            });
        }

        // Re-validates when `required` or `trueValue` changes. Skips the first run.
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

        // Re-derives `checked` when `trueValue` changes.
        effect(() => {
            const trueValue = this.trueValue();
            untracked(() => {
                const value = this._formValue();
                if (value !== NO_FORM_VALUE) this.checked.set(value === trueValue);
            });
        });
    }

    /** Focuses the button. */
    focus(options?: FocusOptions, origin?: FocusOrigin): void {
        const button = this._button().nativeElement;
        if (origin) focusVia(button, origin, options);
        else button.focus(options);
    }

    /** Toggles the switch. Works while disabled, and doesn't emit `change`. */
    toggle(): void {
        this._commit(!this._checked());
    }

    /**
     * Implemented as part of `ControlValueAccessor`.
     * @docs-private
     */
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
        // A required switch must be on.
        return this.required() && control.value !== this.trueValue() ? { required: true } : null;
    }

    registerOnValidatorChange(callback: () => void): void {
        this._onValidatorChange = callback;
    }

    /** Handles a click, Space or Enter on the button. */
    protected _onButtonClick(event: Event): void {
        // The label's own click already reached the host.
        if (this._labelClickPending) {
            this._labelClickPending = false;
            event.stopPropagation();
        }
        if (this._disabled()) return;
        // Read before the cue, which a listener may use to change `checked`.
        const checked = !this._checked();
        this.toggleChange.emit();
        if (this.clickAction() === 'noop') return;
        const value = this._commit(checked);
        this.change.emit({ source: this, checked, value });
    }

    /** Cancels a held Enter, which the browser turns into a click per repeat. */
    protected _onEnterKeydown(event: Event): void {
        if ((event as KeyboardEvent).repeat) event.preventDefault();
    }

    /** Stops the click the browser passes on from a label click. */
    protected _onLabelClick(): void {
        if (this._labelClickPending) return;
        this._labelClickPending = true;
        setTimeout(() => (this._labelClickPending = false));
    }

    /** Deferred, as blur can fire during change detection. */
    protected _onBlur(): void {
        queueMicrotask(() => {
            this._onTouched();
        });
    }

    /** Sets the state and notifies the form. Returns the form value. */
    private _commit(checked: boolean): unknown {
        this.checked.set(checked);
        const value = checked ? this.trueValue() : this.falseValue();
        if (this._formValue() !== NO_FORM_VALUE) this._formValue.set(value);
        this._onChange(value);
        return value;
    }
}
