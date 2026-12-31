import { ChangeDetectionStrategy, Component, inject, ViewEncapsulation } from '@angular/core';
import {
    AbstractControl,
    FormControl,
    ReactiveFormsModule,
    ValidationErrors,
    ValidatorFn
} from '@angular/forms';
import { Button } from '@durusu/ui/button';
import { Field, FieldError, FieldHint, FieldLabel } from '@durusu/ui/field';
import { TextInput } from '@durusu/ui/input';
import { DialogOptions, injectDialogLabels } from './dialog-config';
import { DialogActions, DialogContent, DialogInitialFocus, DialogTitle } from './dialog-content';
import { DialogRef, injectDialogData } from './dialog-ref';

/** Object that can be used to configure the message of `prompt()`. */
export interface DialogMessageOptions extends Omit<DialogOptions, 'data' | 'role'> {
    /** Heading of the dialog, which names it. A question or a noun phrase. */
    title: string;

    /** Text under the title, over the field. */
    message?: string;
}

/** Possible kinds of text `prompt()` asks for. */
export type DialogPromptType = 'text' | 'email' | 'url' | 'tel' | 'password' | 'search';

/** Object that can be used to configure `prompt()`. */
export interface DialogPromptOptions extends DialogMessageOptions {
    /** Label of the field. */
    label: string;

    /** Text the field starts with. */
    value?: string;

    /** Placeholder of the field. */
    placeholder?: string;

    /** Hint under the field. */
    hint?: string;

    /** Kind of text the field takes. Defaults to `'text'`. */
    type?: DialogPromptType;

    /** Whether the text may not be empty. */
    required?: boolean;

    /** Function that returns an error for the text, or `null`. */
    validate?: (value: string) => string | null;

    /** Label of the button that goes ahead, repeating the title's verb. */
    confirmLabel: string;

    /** Label of the cancel button. Defaults to the labels' `cancel`. */
    cancelLabel?: string;
}

/**
 * Content that `prompt()` opens.
 * @docs-private
 */
@Component({
    selector: 'durusu-message-dialog',
    imports: [
        ReactiveFormsModule,
        DialogActions,
        DialogContent,
        DialogInitialFocus,
        DialogTitle,
        Field,
        FieldError,
        FieldHint,
        FieldLabel,
        TextInput,
        Button
    ],
    template: `
        <h2 dialogTitle>{{ data.title }}</h2>
        <!-- The form wraps the body and buttons, so Enter in the field goes ahead. -->
        <form novalidate (submit)="_submit($event)">
            <div dialogContent class="duc-dialog__prompt">
                @if (data.message) {
                    <p class="duc-dialog__message">{{ data.message }}</p>
                }
                <durusu-field>
                    <label fieldLabel>{{ data.label }}</label>
                    <input
                        durusuInput
                        dialogInitialFocus
                        [type]="data.type ?? 'text'"
                        [attr.placeholder]="data.placeholder ?? null"
                        [required]="!!data.required"
                        [formControl]="_value"
                    />
                    @if (data.hint) {
                        <durusu-hint>{{ data.hint }}</durusu-hint>
                    }
                    @if (_value.errors?.['message']; as error) {
                        <durusu-error>{{ error }}</durusu-error>
                    }
                </durusu-field>
            </div>
            <div dialogActions>
                <button durusuButton="text" type="button" (click)="_ref.close(null)">
                    {{ data.cancelLabel ?? _labels.cancel }}
                </button>
                <button durusuButton="filled" type="submit">
                    {{ data.confirmLabel }}
                </button>
            </div>
        </form>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: { class: 'duc-message-dialog' }
})
export class MessageDialog {
    /** What the dialog shows. */
    protected readonly data = injectDialogData<DialogPromptOptions>();

    /** The open dialog, which the buttons close. */
    protected readonly _ref = inject<DialogRef<string | null>>(DialogRef);

    /** The labels, for the words the options leave out. */
    protected readonly _labels = injectDialogLabels();

    /** The prompt's text. */
    protected readonly _value = new FormControl(this.data.value ?? '', {
        nonNullable: true,
        validators: [this._validator()]
    });

    /**
     * Goes ahead with the prompt's text, once it is valid.
     * @docs-private
     */
    protected _submit(event: Event): void {
        event.preventDefault();
        this._value.markAsTouched();
        this._value.updateValueAndValidity();
        if (this._value.valid) this._ref.close(this._value.value);
    }

    /** Creates the validator of the prompt's text, from `required` and `validate`. */
    private _validator(): ValidatorFn {
        const { required, validate } = this.data;
        const message = this._labels.required;
        return (control: AbstractControl): ValidationErrors | null => {
            const value = String(control.value ?? '');
            if (required && !value.trim()) return { required: true, message };
            const error = validate?.(value) ?? null;
            return error ? { message: error } : null;
        };
    }
}
