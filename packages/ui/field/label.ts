import {
    AfterContentChecked,
    Directive,
    ElementRef,
    HostAttributeToken,
    inject,
    input,
    InputSignalWithTransform,
    signal
} from '@angular/core';
import { textOr } from '@durusu/base/utils';
import { IdGenerator } from '@durusu/base/a11y';
import { DURUSU_FIELD, DURUSU_FIELD_LABEL_BOX, FieldHost } from './field-control';

/** Label of a field, on a native `<label>`. */
@Directive({
    selector: 'label[fieldLabel]',
    exportAs: 'fieldLabel',
    host: {
        class: 'duc-field-label',
        '[id]': 'id()',
        '[attr.for]': '_for()',
        // The label's text again, which sizes the gap a label in a box cuts in the box's edge.
        '[attr.data-text]': 'box ? text() : null',
        '(mousedown)': '_onPress($event)',
        '(click)': '_onClick()'
    }
})
export class FieldLabel implements AfterContentChecked {
    private readonly _element = inject<ElementRef<HTMLLabelElement>>(ElementRef).nativeElement;
    private readonly _generatedId = inject(IdGenerator).nextId('duc-field-label');

    /** The field the label belongs to. */
    protected readonly _owner = inject(DURUSU_FIELD, { optional: true });

    /**
     * The box the label is written in, such as an input group's, where it floats.
     * @docs-private
     */
    readonly box = inject(DURUSU_FIELD_LABEL_BOX, { optional: true });

    /** The `for` the label was written with, which it keeps outside a field. */
    protected readonly _ownFor = inject(new HostAttributeToken('for'), { optional: true });

    /** ID of the label, which a control that is not labelable points its `aria-labelledby` at. */
    readonly id: InputSignalWithTransform<string, string | null | undefined> = input(
        this._generatedId,
        { transform: textOr(this._generatedId) }
    );

    /**
     * Text of the label, which sizes the gap in the box's edge.
     * @docs-private
     */
    readonly text = signal('');

    ngAfterContentChecked(): void {
        // Read at each check, on the server too, so the gap is right in the first frame.
        this.text.set(this._element.textContent.trim());
    }

    /**
     * Whether a field is the label's own, rather than one round the label's field.
     * @docs-private
     */
    _belongsTo(field: FieldHost): boolean {
        return this._owner === field;
    }

    /** The control the label points at: its field's, else its box's, else as it was written. */
    protected _for(): string | null {
        if (this._owner) return this._owner.labelFor();
        return this.box ? this.box.labelFor() : this._ownFor;
    }

    /** Keeps focus in a focused control while the user presses its label. */
    protected _onPress(event: MouseEvent): void {
        const control = this._owner?.control();
        if (this.box?.focused() || (control?.boxed && control.focused())) event.preventDefault();
    }

    /** Focuses a control that the label's `for` can't point at. */
    protected _onClick(): void {
        const owner = this._owner ?? this.box;
        if (owner && !owner.labelFor()) owner.focusControl();
    }
}
