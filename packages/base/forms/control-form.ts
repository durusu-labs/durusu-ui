import { afterEveryRender, computed, ElementRef, inject, Signal } from '@angular/core';
import { FormBinding } from './form-binding';
import { ShowErrors } from './forms-config';

/** A control's own inputs that `controlForm()` merges with its form's state. */
export interface ControlFormInputs {
    /** The control's rule for showing errors. `undefined` falls back to the forms config. */
    readonly showErrors: () => ShowErrors | undefined;
    /** An error state set by hand, which wins over the form's. */
    readonly errorState: () => boolean | undefined;
    /** Whether the control's input requires a value. */
    readonly required?: () => boolean;
    /** Whether the control's input disables it. */
    readonly disabled?: () => boolean;
    /** Whether the control's input makes it read-only. */
    readonly readonly?: () => boolean;
}

/** A control's form state: its own inputs merged with its form's. */
export interface ControlForm {
    /** The form bound to the control. */
    readonly binding: FormBinding;
    /** Whether the control shows as invalid. */
    readonly errorState: Signal<boolean>;
    /** Whether the control or its form requires a value. */
    readonly required: Signal<boolean>;
    /** Whether the control or its form disables it. */
    readonly disabled: Signal<boolean>;
    /** Whether the control or a signal form's rule makes it read-only. */
    readonly readonly: Signal<boolean>;
}

/**
 * Creates a value control's form state, whichever form is bound. 
 * Call it in an injection context.
 * @param onChange Called at each event of a reactive or template-driven form.
 * @docs-private
 */
export function controlForm(inputs: ControlFormInputs, onChange?: () => void): ControlForm {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const binding = new FormBinding(element, inputs.showErrors, onChange);
    // Only a reactive or template-driven form needs syncing, so the hook removes itself otherwise.
    const syncHook = afterEveryRender({
        read: () => {
            binding.sync();
            if (!binding.bound || binding.signalForm) syncHook.destroy();
        }
    });
    return {
        binding,
        errorState: computed(() => inputs.errorState() ?? binding.errorState()),
        required: computed(() => !!inputs.required?.() || binding.required()),
        disabled: computed(() => !!inputs.disabled?.() || !!binding.disabled()),
        readonly: computed(() => !!inputs.readonly?.() || binding.readonly())
    };
}
