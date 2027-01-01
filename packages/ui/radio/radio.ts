import {
    afterNextRender,
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChildren,
    DestroyRef,
    Directive,
    DOCUMENT,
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
    Signal,
    signal,
    untracked,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { IdGenerator } from '@durusu/base/a11y';
import { sameValue, UniqueSelectionDispatcher } from '@durusu/base/collections';
import { controlForm, ShowErrors } from '@durusu/base/forms';
import { optionalBooleanAttribute, devWarning, valueOr, finiteNumberOr } from '@durusu/base/utils';
import { connectToField, joinIds } from '@durusu/ui/field';
import { classMap } from '@durusu/ui/common';
import { injectRadioConfig } from './radio-config';
import {
    duplicateRadioValueWarning,
    sharedRadioNameWarning,
    unnamedRadioButtonWarning,
    unnamedRadioGroupWarning,
    valuelessRadioButtonWarning
} from './radio-errors';
import { DURUSU_RADIO_GROUP, RadioChange, RadioCompareFn, RadioLabelPosition } from './radio-types';

/** Value before the group has shown any. */
const UNSET = Symbol('unset');

/** Directive that groups `<durusu-radio-button>`s, one of which is selected. Works with forms. */
@Directive({
    // An element with no view, as a native `<fieldset>` is.
    // eslint-disable-next-line @angular-eslint/directive-selector
    selector: 'durusu-radio-group',
    exportAs: 'durusuRadioGroup',
    host: {
        role: 'radiogroup',
        '[class]': '_hostClasses()',
        '[attr.aria-disabled]': '_disabled() || null',
        '[attr.aria-invalid]': 'errorState() || null',
        '[attr.aria-required]': '_required() || null',
        '[attr.aria-labelledby]': '_labelledBy()',
        '[attr.aria-describedby]': '_describedBy()'
    },
    providers: [
        {
            provide: NG_VALUE_ACCESSOR,
            useExisting: forwardRef(() => RadioGroup),
            multi: true
        },
        {
            provide: DURUSU_RADIO_GROUP,
            useExisting: forwardRef(() => RadioGroup)
        }
    ]
})
export class RadioGroup implements ControlValueAccessor {
    /**
     * Config in effect, shared with the buttons.
     * @docs-private
     */
    readonly _config = injectRadioConfig();

    private readonly _element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    private readonly _generatedName = inject(IdGenerator).nextId('duc-radio-group');

    /** Name every button's input shares. Defaults to a generated name. */
    readonly name = input<string | null | undefined>(this._generatedName);

    /** Value of the selected button. Two-way: `[(value)]`. */
    readonly value = model<unknown>(null);

    /** Function that returns whether two values are the same choice. Defaults to `===`. */
    readonly compareWith = input(sameValue, { transform: valueOr<RadioCompareFn>(sameValue) });

    /** Whether every button is disabled. Also set by a disabled form control. */
    readonly disabled = input(false, { transform: booleanAttribute });

    /** Whether a selection is required. */
    readonly required = input(false, { transform: booleanAttribute });

    /** Whether disabled buttons stay focusable and hoverable. Defaults to the config's. */
    readonly disabledInteractive = input(this._config.disabledInteractive, {
        transform: booleanAttribute
    });

    /** Position of the buttons' labels. A button's own input wins. */
    readonly labelPosition = input('after', { transform: valueOr<RadioLabelPosition>('after') });

    /** IDs of the elements that name the group. A field's label is added after them. */
    readonly ariaLabelledby = input<string | undefined>(undefined, { alias: 'aria-labelledby' });

    /** IDs of the elements that describe the group. A field's hints or errors follow them. */
    readonly ariaDescribedby = input<string | undefined>(undefined, { alias: 'aria-describedby' });

    /** When an invalid group shows its errors. Defaults to the forms config's. */
    readonly showErrors = input<ShowErrors>();

    /** Whether every button shows as invalid, whatever the form says. Unset, the form decides. */
    readonly errorStateInput = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        {
            // `errorState` is the merged state read back, so the input takes another name.
            // eslint-disable-next-line @angular-eslint/no-input-rename
            alias: 'errorState',
            transform: optionalBooleanAttribute
        }
    );

    /** Emits when the user selects a button. Named like the native event. */
    // eslint-disable-next-line @angular-eslint/no-output-native
    readonly change = output<RadioChange>();

    /** Disabled state from `setDisabledState`. */
    private readonly _formDisabled = signal(false);

    /** Form control state merged with the inputs. */
    private readonly _form = controlForm({
        showErrors: this.showErrors,
        errorState: this.errorStateInput,
        required: this.required,
        disabled: this.disabled
    });

    /** Whether the group shows as invalid: `errorState`, else the form's, by `showErrors`. */
    readonly errorState = this._form.errorState;

    /**
     * Whether a selection is required by the input or the form.
     * @docs-private
     */
    readonly _required = this._form.required;

    /**
     * Whether the group is disabled by the input or the form.
     * @docs-private
     */
    readonly _disabled = computed(() => this._form.disabled() || this._formDisabled());

    /** Field around the group, if any. The group names itself with the field's label. */
    private readonly _field = connectToField({
        id: computed(() => null),
        labelable: false,
        disabled: this._disabled,
        required: this._required,
        errorState: this.errorState,
        errors: this._form.binding.errors,
        focus: () => {
            (this.selected() ?? this._buttons().find(button => !button._disabled()))?.focus();
        }
    });

    /** Own names, then the field's label. */
    protected readonly _labelledBy = computed(() =>
        joinIds(this.ariaLabelledby(), this._field?.labelId())
    );

    /** Own descriptions, then the field's hints or errors. */
    protected readonly _describedBy = computed(() =>
        joinIds(this.ariaDescribedby(), this._field?.describedBy())
    );

    /**
     * Name the buttons' inputs share: the bound one, else the generated one.
     * @docs-private
     */
    readonly _name = computed(() => this.name() || this._generatedName);

    /** Every button inside, including a nested group's. */
    private readonly _descendants = contentChildren<RadioButton>(
        forwardRef(() => RadioButton),
        { descendants: true }
    );

    /**
     * This group's buttons, excluding a nested group's.
     * @docs-private
     */
    readonly _buttons: Signal<readonly RadioButton[]> = computed(() =>
        this._descendants().filter(button => button.group === this)
    );

    /** Selected button, if any. */
    readonly selected = computed(() => this._buttons().find(button => button._checked()) ?? null);

    /**
     * The one button Tab reaches: the selected one, else the first not natively disabled.
     * @docs-private
     */
    readonly _tabStop: Signal<RadioButton | undefined> = computed(() => {
        let first: RadioButton | undefined;
        for (const button of this._buttons()) {
            if (button._inputDisabled()) continue;
            if (button._checked()) return button;
            first ??= button;
        }
        return first;
    });

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-radio-group',
            modifiers: [this._disabled() && 'disabled', this.errorState() && 'invalid']
        })
    );

    /** Value last shown on the buttons, to tell it from a button checked from outside. */
    private _lastValue: unknown = UNSET;

    /** Problems already reported, so each is reported once. */
    private readonly _reportedWarnings = new Set<string>();

    private _onChange: (value: unknown) => void = () => undefined;
    private _onTouched: () => void = () => undefined;

    constructor() {
        if (isDevMode()) {
            // After render, once a bound name has landed.
            afterNextRender(() => {
                const host = this._element;
                if (!host.getAttribute('aria-label') && !this._labelledBy()) {
                    devWarning(unnamedRadioGroupWarning());
                }
                // The browser keeps one selection per name and form, whatever groups it spans.
                const own = host.querySelector('input');
                const sharesName = Array.from(
                    (own?.form ?? host.ownerDocument).querySelectorAll('input[type="radio"]')
                ).some(
                    other =>
                        other instanceof HTMLInputElement &&
                        other.name === this._name() &&
                        other.form === own?.form &&
                        !host.contains(other)
                );
                if (sharesName) devWarning(sharedRadioNameWarning(this._name()));
            });
        }

        // Keeps the value and buttons in sync. Tracks each button's value and `checked`.
        effect(() => {
            const value = this.value();
            this.compareWith();
            for (const button of this._buttons()) {
                button.value();
                button._checked();
            }
            untracked(() => {
                this._reconcile(value);
            });
        });
    }

    writeValue(value: unknown): void {
        this.value.set(value);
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

    /**
     * Handles the user selecting `button`. Both `change`s see the form updated.
     * @docs-private
     */
    _select(button: RadioButton, emitButtonChange: () => void): void {
        const value = button.value();
        this.value.set(value);
        this._applyValue();
        this._onChange(value);
        emitButtonChange();
        this.change.emit({ source: button, value });
        // After the listeners, which may have set the value back.
        this._applyValue();
        for (const each of this._buttons()) each._syncInput();
    }

    /**
     * Handles a button's input losing focus.
     * @docs-private
     */
    _markTouched(): void {
        this._onTouched();
    }

    /**
     * Reconciles the value with the buttons. A new group value wins;
     * otherwise a button checked from outside decides, with no `change` and no form update.
     */
    private _reconcile(value: unknown): void {
        const valueChanged = this._lastValue !== UNSET && value !== this._lastValue;
        if (!valueChanged) {
            const buttons = this._buttons();
            const checkedOutside = buttons.find(
                button => button._checked() && button._applied !== true
            );
            const uncheckedOutside = buttons.find(
                button =>
                    !button._checked() &&
                    button._applied === true &&
                    this.compareWith()(button.value(), value)
            );
            if (checkedOutside) {
                value = checkedOutside.value();
                this.value.set(value);
            } else if (uncheckedOutside) {
                value = null;
                this.value.set(value);
            }
        }
        this._applyValue(value);
    }

    /** Selects each button exactly when its value is `value`, by `compareWith`. */
    private _applyValue(value: unknown = this.value()): void {
        this._lastValue = value;
        const compare = this.compareWith();
        let matches = 0;
        for (const button of this._buttons()) {
            const checked = compare(button.value(), value);
            if (checked) matches++;
            button._applied = checked;
            button.checked.set(checked);
        }
        // Valueless buttons all read undefined; selecting one warns on its own.
        if (isDevMode() && matches > 1 && value !== undefined) {
            const message = duplicateRadioValueWarning(matches, value);
            if (!this._reportedWarnings.has(message)) {
                this._reportedWarnings.add(message);
                devWarning(message);
            }
        }
    }
}

/** Component for one choice of several, in a `<durusu-radio-group>` or grouped by `name`. */
@Component({
    selector: 'durusu-radio-button',
    exportAs: 'durusuRadioButton',
    templateUrl: './radio.html',
    styleUrl: './radio.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        '[class]': '_hostClasses()',
        '[id]': '_id()',
        // The input carries these; on the host they would name it twice.
        '[attr.tabindex]': 'null',
        '[attr.name]': 'null',
        '[attr.aria-label]': 'null',
        '[attr.aria-labelledby]': 'null',
        '[attr.aria-describedby]': 'null'
    }
})
export class RadioButton {
    private readonly _dispatcher = inject(UniqueSelectionDispatcher);

    private readonly _document = inject(DOCUMENT);

    private readonly _input = viewChild.required<ElementRef<HTMLInputElement>>('input');

    private readonly _label = viewChild.required<ElementRef<HTMLLabelElement>>('label');

    /** Group this button belongs to, or `null` standalone. */
    readonly group = inject(DURUSU_RADIO_GROUP, { optional: true });

    private readonly _config = this.group?._config ?? injectRadioConfig();

    private readonly _generatedId = inject(IdGenerator).nextId('duc-radio');

    /** ID of the host; the input's adds `-input`. Defaults to a generated ID. */
    readonly id = input<string | null | undefined>(this._generatedId);

    /** Value the group takes when this button is selected. */
    readonly value = input<unknown>();

    /** Name of the input, standalone. A group's name wins. */
    readonly name = input<string | undefined>(undefined);

    /** Tab index of the input when it is the group's tab stop. */
    readonly tabIndex = input(
        numberAttribute(inject(new HostAttributeToken('tabindex'), { optional: true }), 0),
        {
            transform: finiteNumberOr(0)
        }
    );

    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    readonly ariaLabelledby = input<string | undefined>(undefined, { alias: 'aria-labelledby' });

    readonly ariaDescribedby = input<string | undefined>(undefined, { alias: 'aria-describedby' });

    /** Whether the button is selected. Two-way: `[(checked)]`. In a group, follows its value. */
    readonly checked = model(false);

    /**
     * `checked` as a boolean, since a bare attribute passes `''`.
     * @docs-private
     */
    readonly _checked = computed(() => booleanAttribute(this.checked()));

    /** Whether the button is disabled. A disabled group disables it too. */
    readonly disabled = input(false, { transform: booleanAttribute });

    /** Whether a selection is required. A required group requires it too. */
    readonly required = input(false, { transform: booleanAttribute });

    /** Whether a disabled button stays focusable and hoverable. Defaults to the group's. */
    readonly disabledInteractive = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        {
            transform: optionalBooleanAttribute
        }
    );

    /** Position of the label. Defaults to the group's, then `'after'`. */
    readonly labelPosition = input<RadioLabelPosition | undefined>(undefined);

    /** Emits when the user selects this button. Named like the native event, which is stopped. */
    // eslint-disable-next-line @angular-eslint/no-output-native
    readonly change = output<RadioChange>();

    /**
     * Whether the button is disabled by its input or its group.
     * @docs-private
     */
    readonly _disabled = computed(() => this.disabled() || (this.group?._disabled() ?? false));

    /**
     * Whether a disabled button stays focusable.
     * @docs-private
     */
    readonly _disabledInteractive = computed(
        () =>
            this.disabledInteractive() ??
            this.group?.disabledInteractive() ??
            this._config.disabledInteractive
    );

    /**
     * Whether the input is natively disabled; if interactive, it's `aria-disabled`.
     * @docs-private
     */
    readonly _inputDisabled = computed(() => this._disabled() && !this._disabledInteractive());

    protected readonly _ariaDisabled = computed(
        () => this._disabled() && this._disabledInteractive()
    );

    protected readonly _required = computed(
        () => this.required() || (this.group?._required() ?? false)
    );

    /** Group's name, so the browser moves between its buttons on arrow keys. */
    protected readonly _name = computed(() => this.group?._name() ?? this.name() ?? null);

    /** Required state from the group. Validation lives on its form control. */
    protected readonly _errorState = computed(() => this.group?.errorState() ?? false);

    protected readonly _labelPosition = computed(
        () => this.labelPosition() ?? this.group?.labelPosition() ?? 'after'
    );

    protected readonly _id = computed(() => this.id() || this._generatedId);

    protected readonly _inputId = computed(() => `${this._id()}-input`);

    /** Native `value` attribute for form submission: strings and numbers only. */
    protected readonly _nativeValue = computed(() => {
        const value = this.value();
        return typeof value === 'string' || typeof value === 'number' ? String(value) : null;
    });

    /** Own tab index when Tab reaches this button: always standalone, else as the group's stop. */
    protected readonly _tabIndex: Signal<number> = computed(() => {
        if (this._inputDisabled()) return -1;
        const stop = this.group?._tabStop();
        return stop === undefined || stop === this ? this.tabIndex() : -1;
    });

    protected readonly _hostClasses = computed(() => {
        const disabled = this._disabled();
        return classMap({
            block: 'duc-radio',
            modifiers: [
                this._checked() && 'checked',
                disabled && 'disabled',
                disabled && this._disabledInteractive() && 'disabled-interactive',
                this._errorState() && 'invalid',
                this._labelPosition() === 'before' && 'label-before'
            ]
        });
    });

    /** Whether a label click is in flight, so the input's next click is the passed-on one. */
    private _labelClickPending = false;

    /**
     * `checked` as the group last set it; anything else came from outside.
     * @docs-private
     */
    _applied: boolean | undefined;

    constructor() {
        if (isDevMode()) {
            // After render, once the label and name bindings have landed.
            afterNextRender(() => {
                const input = this._input().nativeElement;
                const label = this._label().nativeElement.textContent.trim();
                if (
                    !label &&
                    !input.hasAttribute('aria-label') &&
                    !input.hasAttribute('aria-labelledby')
                ) {
                    devWarning(unnamedRadioButtonWarning());
                }
            });
        }

        // Standalone: the browser unchecked this input silently when another of its name
        // and form was selected. Groups sync their own buttons.
        if (!this.group) {
            inject(DestroyRef).onDestroy(
                this._dispatcher.listen(({ id, name }) => {
                    if (
                        id !== this._id() &&
                        name !== null &&
                        name === this._name() &&
                        this._sharesFormWith(id)
                    ) {
                        this.checked.set(false);
                    }
                })
            );
        }

        // Standalone, a button checked by binding unchecks the others of its name.
        effect(() => {
            if (this.group || !this._checked()) return;
            untracked(() => {
                this._dispatcher.notify(this._id(), this._name());
            });
        });
    }

    /** Focuses the input. */
    focus(options?: FocusOptions): void {
        this._input().nativeElement.focus(options);
    }

    /**
     * Shows the button's state where the browser has flipped the input.
     * @docs-private
     */
    _syncInput(): void {
        this._input().nativeElement.checked = this._checked();
    }

    /** Handles a click, Space or arrow key. Stops the native `change` so `(change)` hears ours. */
    protected _onInputChange(event: Event): void {
        event.stopPropagation();

        // Disabled or already selected: just show every button's state.
        if (this._disabled() || this._checked()) {
            this._syncInput();
            for (const button of this.group?._buttons() ?? []) button._syncInput();
            return;
        }

        if (isDevMode() && this.group && this.value() === undefined) {
            devWarning(valuelessRadioButtonWarning());
        }

        const emitChange = () => {
            this.change.emit({ source: this, value: this.value() });
        };
        if (this.group) {
            this.group._select(this, emitChange);
            return;
        }
        this.checked.set(true);
        this._dispatcher.notify(this._id(), this._name());
        emitChange();
        // After the listeners, which may have set `checked` back.
        this._syncInput();
    }

    /**
     * Cancels an interactive disabled button's click, which the browser then undoes.
     * Also stops a label's passed-on click.
     */
    protected _onInputClick(event: Event): void {
        if (this._ariaDisabled()) {
            event.preventDefault();
            // No `change` follows a cancelled click, so put a group's inputs back.
            for (const button of this.group?._buttons() ?? [this]) button._syncInput();
        }
        if (!this._labelClickPending) return;
        this._labelClickPending = false;
        event.stopPropagation();
    }

    /** Stops the native `input` event of a change the button doesn't act on. */
    protected _onNativeInput(event: Event): void {
        if (this._disabled()) event.stopPropagation();
    }

    /** Marks a label click, so its passed-on click stops at the input. Cleared after the task. */
    protected _onLabelClick(): void {
        if (this._labelClickPending) return;
        this._labelClickPending = true;
        setTimeout(() => (this._labelClickPending = false));
    }

    /** Deferred, since blur can fire during change detection as an input becomes disabled. */
    protected _onBlur(): void {
        const group = this.group;
        if (group) {
            queueMicrotask(() => {
                group._markTouched();
            });
        }
    }

    /** Whether the button with host ID `id` shares this one's form, or neither has one. */
    private _sharesFormWith(id: string): boolean {
        const other = this._document.getElementById(`${id}-input`);
        return (
            !(other instanceof HTMLInputElement) || other.form === this._input().nativeElement.form
        );
    }
}
