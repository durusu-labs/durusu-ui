import {
    booleanAttribute,
    computed,
    DestroyRef,
    Directive,
    effect,
    inject,
    input,
    isDevMode,
    ModelSignal,
    numberAttribute,
    output,
    signal,
    untracked
} from '@angular/core';
import { ControlValueAccessor } from '@angular/forms';
import { controlForm, ShowErrors } from '@durusu/base/forms';
import {
    devWarning,
    optionalBooleanAttribute,
    optionalNumberAttribute,
    snapToStep
} from '@durusu/base/utils';
import { isKeyboardUse } from './slider-keys';
import { SliderPress } from './slider-press';

/** Values a boolean input takes: a binding, or a static attribute's string. */
type BooleanInput = boolean | string | null | undefined;

/** Transforms an input value to a number, or to a fallback for a value that is not one. */
const numberOr = (fallback: number) => (value: unknown) => numberAttribute(value, fallback);

/**
 * Base of every slider: its range, its form state, its names, and what a press and a key share.
 * A slider draws over it and reads the pointer its own way.
 * @docs-private
 */
@Directive()
export abstract class SliderBase<T> implements ControlValueAccessor {
    /** The slider's selector, which starts its warnings. */
    protected abstract readonly _selector: string;

    /** Press under way, which the slider ends at the release. */
    protected abstract readonly _press: SliderPress<unknown>;

    /** Value of the slider. */
    abstract readonly value: ModelSignal<T>;

    /** Emits the value once a change is done: a drag released, or a key or a wheel step. */
    readonly valueCommit = output<T>();

    /** Minimum value. */
    readonly min = input(0, { transform: numberOr(0) });

    /** Maximum value. At or below `min`, the slider cannot move. */
    readonly max = input(100, { transform: numberOr(100) });

    /** Step between values, from `min`. Arrow keys move one, Page Up and Page Down ten. */
    readonly step = input(1, { transform: numberOr(1) });

    /** Value the fill starts from, such as `0` on a -12 to 12 gain. Defaults to the start. */
    readonly origin = input<number | undefined, number | string | null | undefined>(undefined, {
        transform: optionalNumberAttribute
    });

    /** Whether the slider is disabled. */
    readonly disabled = input(false, { transform: booleanAttribute });

    /** Whether the slider is read-only: focusable, but not moved. */
    readonly readonly = input(false, { transform: booleanAttribute });

    /** When an invalid slider shows its errors. Defaults to the forms config's. */
    readonly showErrors = input<ShowErrors>();

    /** Whether the slider shows as invalid, overriding the form. */
    readonly errorStateInput = input<boolean | undefined, BooleanInput>(undefined, {
        // `errorState` is the state read back, so the input it merges takes another name.
        // eslint-disable-next-line @angular-eslint/no-input-rename
        alias: 'errorState',
        transform: optionalBooleanAttribute
    });

    /** Accessible name of the slider. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /** ID of the element that names the slider. */
    readonly ariaLabelledby = input<string | undefined>(undefined, { alias: 'aria-labelledby' });

    /** IDs of the elements that describe the slider. */
    readonly ariaDescribedby = input<string | undefined>(undefined, {
        alias: 'aria-describedby'
    });

    /** Disabled state from the form's `setDisabledState`. */
    private readonly _formDisabled = signal(false);

    /** Form state, merged with the slider's own inputs. */
    protected readonly _form = controlForm({
        showErrors: this.showErrors,
        errorState: this.errorStateInput,
        disabled: this.disabled,
        readonly: this.readonly
    });

    /** Whether the slider shows as invalid. */
    readonly errorState = this._form.errorState;

    /** @docs-private */
    readonly _disabled = computed(() => this._form.disabled() || this._formDisabled());

    /** @docs-private */
    readonly _readonly = this._form.readonly;

    /** Whether a press, a key or a wheel moves the slider. */
    protected readonly _interactive = computed(() => !this._disabled() && !this._readonly());

    /** Step in use: `1` for a step that never moves. */
    protected readonly _step = computed(() => {
        const step = this.step();
        return step > 0 && Number.isFinite(step) ? step : 1;
    });

    /** Whether a press, not a key, focused the slider, which then shows no focus ring. */
    protected readonly _pointerFocus = signal(false);

    protected _onChange: (value: T) => void = () => undefined;
    protected _onTouched: () => void = () => undefined;

    constructor() {
        // A slider disabled or made read-only under a press lets go of it.
        effect(() => {
            if (!this._interactive()) untracked(() => this._cancelPress());
        });
        inject(DestroyRef).onDestroy(() => this._press.end());
        if (isDevMode()) {
            effect(() => {
                const [min, max, step] = [this.min(), this.max(), this.step()];
                untracked(() => {
                    if (!(max > min)) {
                        devWarning(
                            `[${this._selector}] min="${String(min)}" and max="${String(max)}" ` +
                                'leave no range, so it cannot move: give a min less than max.'
                        );
                    }
                    if (!(step > 0) || !Number.isFinite(step)) {
                        devWarning(
                            `[${this._selector}] step="${String(step)}" never moves, so 1 is ` +
                                'used: give a step more than 0.'
                        );
                    }
                });
            });
        }
    }

    /**
     * Implemented as part of `ControlValueAccessor`.
     * @docs-private
     */
    abstract writeValue(value: unknown): void;

    /**
     * Implemented as part of `ControlValueAccessor`.
     * @docs-private
     */
    registerOnChange(callback: (value: T) => void): void {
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
    }

    /** Ends a press under way, committing what it changed. */
    protected abstract _cancelPress(): void;

    /** Gets the value on the step grid nearest a number, within the range. */
    protected _snap(value: number): number {
        return snapToStep(value, this.min(), this.max(), this._step());
    }

    /** Shows the focus ring a press hid, once a key is used. */
    protected _noteKey(event: KeyboardEvent): void {
        if (isKeyboardUse(event)) this._pointerFocus.set(false);
    }
}
