import { afterRenderEffect, computed, isDevMode, Signal } from '@angular/core';
import { ControlError } from '@durusu/base/forms';
import { devWarning } from '@durusu/base/utils';
import { FieldError } from './error';
import { FieldErrorMessage, injectFieldConfig } from './field-config';
import { duplicateHintWarning } from './field-errors';
import { FieldHint } from './hint';

/** What a field's messages need from its control. */
interface MessagesControl {
    readonly errorState: Signal<boolean>;
    readonly errors?: Signal<readonly ControlError[]>;
}

/**
 * Messages of a field: which describe the control, and the words for an unwritten error.
 * @docs-private
 */
interface FieldMessages {
    /** Message for the control's first error that has one, used when no error is given. */
    readonly message: Signal<string | null>;
    /** Whether the errors replace the hints. */
    readonly showErrors: Signal<boolean>;
    /** IDs of the hints or, while errors are shown, of the errors. */
    readonly describedBy: Signal<string | null>;
}

/**
 * Works out a field's messages from its control, hints and errors.
 * @param messageId ID of the error the field words itself.
 * @docs-private
 */
export function fieldMessages(
    control: Signal<MessagesControl | null | undefined>,
    hints: Signal<readonly FieldHint[]>,
    errors: Signal<readonly FieldError[]>,
    messageId: string
): FieldMessages {
    const config = injectFieldConfig();

    const message = computed(() => {
        if (errors().length > 0) return null;
        const words = config.errorMessages;
        for (const error of control()?.errors?.() ?? []) {
            // Only the config's own keys, since an error's validator could be `toString`.
            const each: FieldErrorMessage | undefined =
                error.message ||
                (Object.prototype.hasOwnProperty.call(words, error.validator)
                    ? words[error.validator]
                    : undefined);
            const text = typeof each === 'function' ? each(error) : each;
            // An error with no words is passed over, as one with no entry in the config is.
            if (text) return text;
        }
        return null;
    });

    const showErrors = computed(
        () => !!control()?.errorState() && (errors().length > 0 || message() !== null)
    );

    const describedBy = computed(() => {
        let ids: string[];
        if (!showErrors()) {
            ids = hints().map(hint => hint.id());
        } else if (errors().length > 0) {
            ids = errors().map(error => error.id());
        } else {
            ids = [messageId];
        }
        return ids.join(' ') || null;
    });

    if (isDevMode()) {
        // After a render, since a hint that was just made hasn't been told its end yet.
        afterRenderEffect(() => {
            const aligns = hints().map(hint => hint.align());
            for (const align of ['start', 'end']) {
                if (aligns.filter(each => each === align).length > 1) {
                    devWarning(duplicateHintWarning(align));
                }
            }
        });
    }

    return { message, showErrors, describedBy };
}
