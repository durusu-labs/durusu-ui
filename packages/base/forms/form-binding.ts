import {
    afterNextRender,
    computed,
    DestroyRef,
    DOCUMENT,
    effect,
    inject,
    Injector,
    signal
} from '@angular/core';
import {
    AbstractControl,
    CheckboxRequiredValidator,
    FormControl,
    FormGroupDirective,
    NgControl,
    NgForm,
    RequiredValidator,
    Validators
} from '@angular/forms';
import { FORM_FIELD, FormField } from '@angular/forms/signals';
import { Subscription } from 'rxjs';
import { DISABLED_GROUP } from './disabled-group-token';
import { ErrorStateContext, injectFormsConfig, ShowErrors } from './forms-config';

/** A validation error read alike from every kind of form, with its validator's parameters. */
export interface ControlError {
    /** Name of the validator that failed, such as `'required'`. */
    readonly validator: string;
    /** Message a signal form's validator gives. */
    readonly message?: string;
    /** Parameters of the validator, such as `requiredLength`. */
    readonly [param: string]: unknown;
}

/** An empty control, which a `required` attribute's validator refuses when it is on. */
const EMPTY_CONTROL = new FormControl(null);

/**
 * The form bound to a control, whether a signal form's `[formField]`, a reactive form or
 * `ngModel`, read as signals. Create it in an injection context and call `sync()` after render.
 * @docs-private
 */
export class FormBinding {
    private readonly _injector = inject(Injector);
    private readonly _formsConfig = injectFormsConfig();
    private readonly _disabledGroup = inject(DISABLED_GROUP, { optional: true });
    private readonly _parentForm =
        inject(FormGroupDirective, { optional: true }) ?? inject(NgForm, { optional: true });

    private _directivesFound = false;
    private _signalField: FormField<unknown> | null = null;
    private _ngControl: NgControl | null = null;

    /** Counts a reactive or template-driven form's events, so the signals update. */
    private readonly _eventCount = signal(0);

    /** Whether a signal form's `<form>` is submitted, until it is reset. */
    private readonly _signalFormSubmitted = signal(false);

    /** Whether the control requires a value, as last seen by `sync()`. */
    private readonly _requiredWhenSynced = signal(false);

    /** Whether the parent form was submitted at the last `sync()`, as `resetForm()` sends no event. */
    private _submittedWhenSynced = false;

    /** The control whose events are heard, since `[formControl]` may swap it. */
    private _watchedControl: AbstractControl | null = null;
    private _controlEvents: Subscription | undefined;

    /** Whether any form is bound. */
    get bound(): boolean {
        return !!(this._field() ?? this._control());
    }

    /** Whether the form is a signal form, which writes the control's attributes itself. */
    get signalForm(): boolean {
        return !!this._field();
    }

    /** The form's value. */
    readonly value = computed<unknown>(() => {
        const state = this._field()?.state();
        this._eventCount();
        return state ? state.value() : this._control()?.value;
    });

    /**
     * Whether the form, or a disabled group around the control such as a field set, disables the
     * control, or `undefined` when neither does and no form is bound.
     */
    readonly disabled = computed<boolean | undefined>(() => {
        if (this._disabledGroup?.()) return true;
        const state = this._field()?.state();
        if (state) return state.disabled();
        this._eventCount();
        const control = this._control();
        return control ? !!control.disabled : undefined;
    });

    /** Whether a signal form's rule makes the control read-only. */
    readonly readonly = computed(() => !!this._field()?.state().readonly());

    /**
     * Whether the form requires a value: by a signal form's rule, a `required` validator, or a
     * `required` attribute on a template-driven or reactive control. Validators added with an
     * event, such as `updateValueAndValidity()`, show at once; others at the next render.
     */
    readonly required = computed(() => {
        const state = this._field()?.state();
        if (state) return state.required();
        this._eventCount();
        this._requiredWhenSynced();
        return this._requiresValue();
    });

    /** The form's validation errors for the control, in the form's order. */
    readonly errors = computed<readonly ControlError[]>(() => {
        const state = this._field()?.state();
        if (state) {
            return state.errors().map(error => {
                const params: Record<string, unknown> = { ...error };
                delete params['kind'];
                delete params['fieldTree'];
                delete params['formField'];
                return { ...params, validator: error.kind };
            });
        }
        this._eventCount();
        const errors = this._control()?.errors;
        if (!errors) return [];
        return Object.entries(errors).map(([validator, params]: [string, unknown]) =>
            typeof params === 'object' && params !== null ? { ...params, validator } : { validator }
        );
    });

    /** Whether the control should show its errors, by its rule. */
    readonly errorState = computed(() => {
        const context = this._errorStateContext();
        if (!context) return false;
        const rule = this._showErrors() ?? this._formsConfig.showErrors;
        if (typeof rule === 'function') return rule(context);
        if (!context.invalid) return false;
        if (context.submitted) return true;
        return rule === 'touched' ? context.touched : rule === 'dirty' && context.dirty;
    });

    /**
     * @param element The control's element, whose `<form>` submit is heard.
     * @param _showErrors The control's rule for showing errors, or `undefined` for the config's.
     * @param _onChange Called at each event of a reactive or template-driven form.
     */
    constructor(
        element: HTMLElement,
        private readonly _showErrors: () => ShowErrors | undefined,
        private readonly _onChange: () => void = () => undefined
    ) {
        const destroyRef = inject(DestroyRef);
        const submits = this._parentForm?.ngSubmit.subscribe(() => this._onFormEvent());
        destroyRef.onDestroy(() => {
            submits?.unsubscribe();
            this._controlEvents?.unsubscribe();
        });
        // Only a signal form's control listens for submit, so controls without a form cost nothing.
        afterNextRender(
            () => {
                if (this._field()) this._listenForSubmit(element, destroyRef);
            },
            { injector: this._injector }
        );
    }

    /** Picks up a swapped control, changed validators and a reset form. Call after every render. */
    sync(): void {
        const ngControl = this._control();
        if (!ngControl && this._watchedControl === null) return;
        const control = ngControl?.control ?? null;
        const submitted = !!this._parentForm?.submitted;
        if (control !== this._watchedControl || submitted !== this._submittedWhenSynced) {
            if (control !== this._watchedControl) {
                this._controlEvents?.unsubscribe();
                this._watchedControl = control;
                this._controlEvents = control?.events.subscribe(() => this._onFormEvent());
            }
            this._submittedWhenSynced = submitted;
            this._eventCount.update(count => count + 1);
        }
        this._requiredWhenSynced.set(this._requiresValue());
    }

    /** Whether the watched control has a required validator or an enabled `required` attribute. */
    private _requiresValue(): boolean {
        // Before the first sync, as on the server, the directive's control is read directly.
        const control = this._watchedControl ?? this._control()?.control;
        if (!control) return false;
        // Validators compare by reference, as Angular does.
        if (control.hasValidator(Validators.required)) return true;
        if (control.hasValidator(Validators.requiredTrue)) return true;
        const ownElementOnly = { self: true, optional: true } as const;
        const attributes = [
            this._injector.get(RequiredValidator, null, ownElementOnly),
            this._injector.get(CheckboxRequiredValidator, null, ownElementOnly)
        ];
        return attributes.some(attribute => !!attribute?.validate(EMPTY_CONTROL));
    }

    /** The signal form's binding on the control. */
    private _field(): FormField<unknown> | null {
        this._findDirectives();
        return this._signalField;
    }

    /** The reactive or template-driven form's directive on the control. */
    private _control(): NgControl | null {
        this._findDirectives();
        return this._ngControl;
    }

    /** Looks up the form directives once, after construction, as a control may be its accessor. */
    private _findDirectives(): void {
        if (this._directivesFound) return;
        this._directivesFound = true;
        const ownElementOnly = { self: true, optional: true } as const;
        this._signalField = this._injector.get(FORM_FIELD, null, ownElementOnly);
        // A signal form provides its own `NgControl`, so its state is read instead.
        this._ngControl = this._signalField
            ? null
            : this._injector.get(NgControl, null, ownElementOnly);
    }

    /** Follows a signal form's `<form>` being submitted and reset. */
    private _listenForSubmit(element: HTMLElement, destroyRef: DestroyRef): void {
        const document = this._injector.get(DOCUMENT);
        const onSubmitOrReset = (event: Event) => {
            if (event.target === element.closest('form')) {
                this._signalFormSubmitted.set(event.type === 'submit');
            }
        };
        document.addEventListener('submit', onSubmitOrReset, true);
        document.addEventListener('reset', onSubmitOrReset, true);
        destroyRef.onDestroy(() => {
            document.removeEventListener('submit', onSubmitOrReset, true);
            document.removeEventListener('reset', onSubmitOrReset, true);
        });

        // A reset in code takes the field from touched or dirty back to neither.
        let wasUsed = false;
        effect(
            () => {
                const state = this._field()?.state();
                const used = !!state && (state.touched() || state.dirty());
                if (wasUsed && !used) this._signalFormSubmitted.set(false);
                wasUsed = used;
            },
            { injector: this._injector }
        );
    }

    /** Gets the state the rule reads, or `null` when no form is bound. */
    private _errorStateContext(): ErrorStateContext | null {
        const state = this._field()?.state();
        this._eventCount();
        const control = state ? null : this._control();
        const submitted = !!this._parentForm?.submitted || this._signalFormSubmitted();
        if (state) {
            return {
                invalid: state.invalid(),
                touched: state.touched(),
                dirty: state.dirty(),
                submitted
            };
        }
        if (!control) return null;
        return {
            invalid: !!control.invalid,
            touched: !!control.touched,
            dirty: !!control.dirty,
            submitted
        };
    }

    private _onFormEvent(): void {
        this._onChange();
        this._eventCount.update(count => count + 1);
    }
}
