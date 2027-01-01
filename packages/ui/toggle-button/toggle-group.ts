import {
    afterNextRender,
    booleanAttribute,
    computed,
    contentChildren,
    Directive,
    ElementRef,
    forwardRef,
    inject,
    input,
    isDevMode,
    model,
    output,
    Signal,
    signal
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { controlForm, ShowErrors } from '@durusu/base/forms';
import { optionalBooleanAttribute, devWarning, valueOr } from '@durusu/base/utils';
import { getDirection } from '@durusu/base/bidi';
import { connectToField, joinIds } from '@durusu/ui/field';
import { Orientation, Size, classMap } from '@durusu/ui/common';
import { ToggleButton } from './toggle-button';
import { injectToggleButtonConfig } from './toggle-button-config';
import {
    toggleButtonCountWarning,
    unnamedToggleGroupWarning,
    valuelessToggleButtonWarning
} from './toggle-button-errors';
import { DURUSU_TOGGLE_GROUP, ToggleButtonChange } from './toggle-button-types';

/** Recommended range for the number of toggles in a group. */
const MIN_TOGGLES = 2;
const MAX_TOGGLES = 5;

/** Group of toggle buttons drawn as one control, selecting one or, with `multiple`, many. */
@Directive({
    // A directive, since the element has no view.
    // eslint-disable-next-line @angular-eslint/directive-selector
    selector: 'durusu-toggle-group',
    exportAs: 'durusuToggleGroup',
    host: {
        '[class]': '_hostClasses()',
        '[attr.role]': '_isRadioGroup() ? "radiogroup" : "group"',
        '[attr.aria-disabled]': '_disabled() || null',
        '[attr.aria-invalid]': 'errorState() || null',
        '[attr.aria-required]': '(_isRadioGroup() && _required()) || null',
        '[attr.aria-labelledby]': '_labelledBy()',
        '[attr.aria-describedby]': '_describedBy()',
        '(keydown)': '_onKeydown($event)',
        '(focusin)': '_onFocusin($event)',
        '(focusout)': '_onFocusout($event)'
    },
    providers: [
        {
            provide: NG_VALUE_ACCESSOR,
            useExisting: forwardRef(() => ToggleGroup),
            multi: true
        },
        { provide: DURUSU_TOGGLE_GROUP, useExisting: forwardRef(() => ToggleGroup) }
    ]
})
export class ToggleGroup<T = unknown> implements ControlValueAccessor {
    private readonly _host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _config = injectToggleButtonConfig();

    /** Value of the group: the selected toggle's value, or an array with `multiple`. */
    readonly value = model<T>(null as T);

    /** Whether multiple toggles can be selected. */
    readonly multiple = input(false, { transform: booleanAttribute });

    /** Whether pressing the selected toggle of a single-selection group clears the value. */
    readonly allowEmpty = input(false, { transform: booleanAttribute });

    /** Whether the toggles stand apart, each with its own border and corners. */
    readonly separated = input(false, { transform: booleanAttribute });

    /** Orientation of the group. */
    readonly orientation = input('horizontal', { transform: valueOr<Orientation>('horizontal') });

    /** Size of the group. Defaults to the config's. */
    readonly size = input<Size>();

    /** Whether selected toggles show a checkmark. Defaults to the config's. */
    readonly showCheckmark = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { transform: optionalBooleanAttribute }
    );

    /** Whether every toggle is disabled. */
    readonly disabled = input(false, { transform: booleanAttribute });

    /** Whether a toggle must be selected. */
    readonly required = input(false, { transform: booleanAttribute });

    /** When an invalid group shows its errors. Defaults to the forms config's. */
    readonly showErrors = input<ShowErrors>();

    /** Whether the group shows as invalid, overriding the form. */
    readonly errorStateInput = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        {
            // Aliased, since `errorState` is the resolved state.
            // eslint-disable-next-line @angular-eslint/no-input-rename
            alias: 'errorState',
            transform: optionalBooleanAttribute
        }
    );

    /** Whether disabled toggles stay focusable and hoverable. Defaults to the config's. */
    readonly disabledInteractive = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { transform: optionalBooleanAttribute }
    );

    /**
     * Whether the arrow keys select in a single-selection group that cannot be emptied.
     * Defaults to the config's.
     */
    readonly selectionFollowsFocus = input<
        boolean | undefined,
        boolean | string | null | undefined
    >(undefined, { transform: optionalBooleanAttribute });

    /** Ids of the elements that label the group. */
    readonly ariaLabelledby = input<string | undefined>(undefined, { alias: 'aria-labelledby' });

    /** Ids of the elements that describe the group. */
    readonly ariaDescribedby = input<string | undefined>(undefined, { alias: 'aria-describedby' });

    /** Emits when the user changes the value. */
    // eslint-disable-next-line @angular-eslint/no-output-native
    readonly change = output<ToggleButtonChange<T>>();

    /** Whether the form disabled the group. */
    private readonly _formDisabled = signal(false);

    /** Form state merged with the inputs. */
    private readonly _form = controlForm({
        showErrors: this.showErrors,
        errorState: this.errorStateInput,
        required: this.required,
        disabled: this.disabled
    });

    /** Whether the group shows as invalid. */
    readonly errorState = this._form.errorState;

    /**
     * Whether a toggle must be selected.
     * @docs-private
     */
    readonly _required = this._form.required;

    /**
     * Whether the group is disabled.
     * @docs-private
     */
    readonly _disabled = computed(() => this._form.disabled() || this._formDisabled());

    /** Toggles inside, including nested groups' toggles. */
    private readonly _descendants = contentChildren<ToggleButton>(
        forwardRef(() => ToggleButton),
        { descendants: true }
    );

    /**
     * Toggles of this group, in page order.
     * @docs-private
     */
    readonly _toggles: Signal<readonly ToggleButton[]> = computed(() =>
        this._descendants().filter(toggle => toggle.group === this)
    );

    /**
     * Whether the group is a radio group: one toggle is selected and stays selected. A group
     * that can be emptied or holds several is a group of pressed buttons instead.
     * @docs-private
     */
    readonly _isRadioGroup = computed(() => !this.multiple() && !this.allowEmpty());

    /** Toggle the arrow keys last reached in a group of pressed buttons. */
    private readonly _lastFocused = signal<ToggleButton | undefined>(undefined);

    /**
     * The one toggle that Tab reaches.
     * @docs-private
     */
    readonly _tabStop: Signal<ToggleButton | undefined> = computed(() => {
        const focusable = this._toggles().filter(toggle => !toggle._nativeDisabled());
        if (!this._isRadioGroup()) {
            const last = this._lastFocused();
            if (last && focusable.includes(last)) return last;
        }
        return focusable.find(toggle => toggle._checked()) ?? focusable[0];
    });

    /** Field around the group, which labels and describes it. */
    private readonly _field = connectToField({
        id: computed(() => null),
        labelable: false,
        disabled: this._disabled,
        required: this._required,
        errorState: this.errorState,
        errors: this._form.binding.errors,
        focus: () => {
            this._tabStop()?.focus();
        }
    });

    /** Ids of the labels, then the field's label. */
    protected readonly _labelledBy = computed(() =>
        joinIds(this.ariaLabelledby(), this._field?.labelId())
    );

    /** Ids of the descriptions, then the field's hints or errors. */
    protected readonly _describedBy = computed(() =>
        joinIds(this.ariaDescribedby(), this._field?.describedBy())
    );

    protected readonly _hostClasses = computed(() => {
        return classMap({
            block: 'duc-toggle-group',
            modifiers: [
                this.size() ?? this._config.size,
                this.orientation(),
                this.separated() && 'separated',
                this._disabled() && 'disabled',
                this.errorState() && 'invalid'
            ]
        });
    });

    private _onChange: (value: T) => void = () => undefined;
    private _onTouched: () => void = () => undefined;

    constructor() {
        if (isDevMode()) {
            // After render, so bound names and toggles are in place.
            afterNextRender(() => {
                const host = this._host;
                if (!host.getAttribute('aria-label') && !this._labelledBy()) {
                    devWarning(unnamedToggleGroupWarning(), host);
                }
                const count = this._toggles().length;
                if (count < MIN_TOGGLES || count > MAX_TOGGLES) {
                    devWarning(toggleButtonCountWarning(count), host);
                }
            });
        }
    }

    writeValue(value: T): void {
        this.value.set(value);
    }

    registerOnChange(callback: (value: T) => void): void {
        this._onChange = callback;
    }

    registerOnTouched(callback: () => void): void {
        this._onTouched = callback;
    }

    setDisabledState(isDisabled: boolean): void {
        this._formDisabled.set(isDisabled);
    }

    /**
     * Whether a toggle's value is selected.
     * @docs-private
     */
    _isSelected(toggle: ToggleButton): boolean {
        const value = this.value();
        if (this.multiple()) return Array.isArray(value) && value.includes(toggle.value());
        return value === toggle.value();
    }

    /**
     * Updates the value when the user presses a toggle.
     * @docs-private
     */
    _press(toggle: ToggleButton): void {
        const pressed = toggle.value();
        if (isDevMode() && pressed === undefined) {
            devWarning(valuelessToggleButtonWarning(), toggle._host);
        }
        const selected = this._isSelected(toggle);
        // A radio group keeps its selection.
        if (selected && this._isRadioGroup()) return;

        let value: T;
        if (this.multiple()) {
            value = this._toggles()
                .filter(each => (each.value() === pressed ? !selected : this._isSelected(each)))
                .map(each => each.value()) as T;
        } else {
            value = (selected ? null : pressed) as T;
        }
        this.value.set(value);
        this._onChange(value);
        this.change.emit({ source: toggle, checked: !selected, value });
    }

    /** Moves focus with the arrow keys, Home and End, and selects where selection follows it. */
    protected _onKeydown(event: KeyboardEvent): void {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const toggles = this._toggles().filter(toggle => !toggle._nativeDisabled());
        const current = toggles.findIndex(toggle => toggle._host === event.target);
        if (current < 0) return;

        // Left and right swap in RTL.
        const back = getDirection(this._host) === 'rtl' ? 1 : -1;
        const steps: Readonly<Record<string, number>> = {
            ArrowDown: 1,
            ArrowUp: -1,
            ArrowLeft: back,
            ArrowRight: -back,
            Home: -current,
            End: toggles.length - 1 - current
        };
        const step = steps[event.key];
        if (step === undefined) return;
        event.preventDefault();

        const next = toggles[(current + step + toggles.length) % toggles.length];
        if (!next) return;
        next.focus();
        if (!this._isRadioGroup()) return;
        const follows = this.selectionFollowsFocus() ?? this._config.selectionFollowsFocus;
        if (follows && !next._disabled()) this._press(next);
    }

    /** Remembers the focused toggle, which stays the tab stop of a group of pressed buttons. */
    protected _onFocusin(event: FocusEvent): void {
        this._lastFocused.set(this._toggles().find(toggle => toggle._host === event.target));
    }

    /** Marks the group touched once focus leaves it. */
    protected _onFocusout(event: FocusEvent): void {
        if (!this._host.contains(event.relatedTarget as Node | null)) this._onTouched();
    }
}
