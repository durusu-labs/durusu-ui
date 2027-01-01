import { computed, Directive, inject, input, InputSignalWithTransform } from '@angular/core';
import { IdGenerator } from '@durusu/base/a11y';
import { valueOr, textOr } from '@durusu/base/utils';
import { classMap } from '@durusu/ui/common';
import { FieldHintAlign } from './field-types';

/** Hint of a field, read with the control. One fits at each end of the line. */
@Directive({
    // An element of its own, since a line of text has no host element to borrow.
    // eslint-disable-next-line @angular-eslint/directive-selector
    selector: 'durusu-hint',
    host: {
        '[class]': '_hostClasses()',
        '[id]': 'id()',
        // `align` is an input, but a browser would read the attribute as `text-align`.
        '[attr.align]': 'null'
    }
})
export class FieldHint {
    private readonly _generatedId = inject(IdGenerator).nextId('duc-field-hint');

    /** The host's classes. */
    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-field',
            element: 'hint',
            modifiers: [['end', this.align() === 'end']]
        })
    );

    /** End of the line that the hint sits at. Defaults to `'start'`. */
    readonly align = input('start', { transform: valueOr<FieldHintAlign>('start') });

    /** ID of the hint, which the control's `aria-describedby` points at. */
    readonly id: InputSignalWithTransform<string, string | null | undefined> = input(
        this._generatedId,
        { transform: textOr(this._generatedId) }
    );
}
