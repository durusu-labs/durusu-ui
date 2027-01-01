import { Directive, inject, input, InputSignalWithTransform } from '@angular/core';
import { textOr } from '@durusu/base/utils';
import { IdGenerator } from '@durusu/base/a11y';

/** Error message of a field, shown in place of the hints while the control is invalid. */
@Directive({
    // An element of its own, since a line of text has no host element to borrow.
    // eslint-disable-next-line @angular-eslint/directive-selector
    selector: 'durusu-error',
    host: {
        class: 'duc-field__error',
        '[id]': 'id()'
    }
})
export class FieldError {
    private readonly _generatedId = inject(IdGenerator).nextId('duc-field-error');

    /** ID of the error, which the control's `aria-describedby` points at. */
    readonly id: InputSignalWithTransform<string, string | null | undefined> = input(
        this._generatedId,
        { transform: textOr(this._generatedId) }
    );
}
