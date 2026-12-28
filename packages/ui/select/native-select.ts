import {
    afterEveryRender,
    booleanAttribute,
    computed,
    Directive,
    ElementRef,
    inject,
    input,
    InputSignalWithTransform,
    signal
} from '@angular/core';
import { IdGenerator } from '@durusu/base/a11y';
import { FormBinding, ShowErrors } from '@durusu/base/forms';
import { StylesRegistry } from '@durusu/base/utils';
import { classMap, Size } from '@durusu/ui/common';
import { BoxedFieldControl, connectToField, FieldContext, joinIds } from '@durusu/ui/field';
import { connectToInputGroup, InputGroupContext } from '@durusu/ui/input-group';
import { _NativeSelectStylesLoader } from './native-select-styles-loader';
import { injectSelectConfig } from './select-config';

/** Directive that makes a native `<select>` a field's control, drawn as the select is. */
@Directive({
    selector: 'select[nativeSelect]',
    exportAs: 'nativeSelect',
    host: {
        '[class]': '_hostClasses()',
        '[id]': 'id()',
        // A server sends this too. A form may write it as well, so each render checks it.
        '[disabled]': 'disabled()',
        '[attr.aria-invalid]': 'errorState() || null',
        '[attr.aria-describedby]': '_describedBy()',
        // A required validator doesn't add the `required` attribute, so it's announced here.
        '[attr.aria-required]': '_requiredByForm() || null',
        '(focus)': '_focused.set(true)',
        '(blur)': '_focused.set(false)',
        '(change)': '_sync()'
    }
})
export class NativeSelect implements BoxedFieldControl {
    private readonly _config = injectSelectConfig();
    private readonly _field: FieldContext | null;
    private readonly _group: InputGroupContext | null;

    /** The native element. */
    readonly element = inject<ElementRef<HTMLSelectElement>>(ElementRef).nativeElement;

    private readonly _generatedId = inject(IdGenerator).nextId('duc-native-select');

    /** ID of the element. Generated when not given. */
    readonly id: InputSignalWithTransform<string, string | null | undefined> = input(
        this._generatedId,
        { transform: (id: string | null | undefined) => id || this._generatedId }
    );

    /** IDs of the select's own descriptions, read before the field's hints or errors. */
    readonly ariaDescribedby = input<string | undefined>(undefined, {
        alias: 'aria-describedby'
    });

    /** Whether the select is disabled when no form says so. The directive owns the property. */
    // eslint-disable-next-line @angular-eslint/no-input-rename
    readonly disabledInput = input(false, { alias: 'disabled', transform: booleanAttribute });

    /** When an invalid select shows its errors. Defaults to the config's value. */
    readonly showErrors = input<ShowErrors>();

    /** Form bound to the select, whichever kind it is. */
    private readonly _form = new FormBinding(
        this.element,
        () => this.showErrors() ?? this._config.showErrors,
        // A form can write the element outside a render, such as on `setValue()`.
        () => {
            this._sync();
        }
    );

    /** 
     * Implemented as part of `BoxedFieldControl`. 
     * @docs-private 
     */
    readonly boxed = true;

    /** 
     * Implemented as part of `BoxedFieldControl`. 
     * @docs-private 
     */
    readonly boxElement = this.element;

    /** 
     * Implemented as part of `BoxedFieldControl`. 
     * @docs-private 
     */
    readonly labelable = true;

    /** 
     * Implemented as part of `BoxedFieldControl`. 
     * @docs-private 
     */
    readonly controlType = 'native-select';

    /** 
     * Whether the element has focus. 
     * @docs-private 
     */
    readonly _focused = signal(false);

    /** 
     * Implemented as part of `BoxedFieldControl`. 
     * @docs-private 
     */
    readonly focused = this._focused.asReadonly();

    // Read from the element after each render and change, since forms and scripts change it.
    private readonly _blank = signal(false);
    private readonly _nativeRequired = signal(this.element.required);

    /** Whether the select shows no text: nothing is chosen, or an option with no label is. */
    readonly empty = this._blank.asReadonly();

    /** 
     * Implemented as part of `BoxedFieldControl`. 
     * @docs-private 
     */
    readonly disabled = computed(() => this._form.disabled() ?? this.disabledInput());

    /** Whether a validator, rather than the `required` attribute, makes the select required. */
    protected readonly _requiredByForm = computed(
        () => !this._nativeRequired() && this._form.required()
    );

    /** 
     * Implemented as part of `BoxedFieldControl`. 
     * @docs-private 
     */
    readonly required = computed(() => this._nativeRequired() || this._form.required());

    /** 
     * Implemented as part of `BoxedFieldControl`. 
     * @docs-private 
     */
    readonly errorState = computed(() => !this.disabled() && this._form.errorState());

    /** 
     * Implemented as part of `BoxedFieldControl`. 
     * @docs-private 
     */
    readonly errors = this._form.errors;

    /** The select's own descriptions, followed by those of the field round it or its group. */
    protected readonly _describedBy = computed(() =>
        joinIds(this.ariaDescribedby(), this._field?.describedBy(), this._group?.describedBy())
    );

    /** 
     * Size of the select's own box: its field's, or else the config's. 
     * @docs-private 
     */
    readonly size = computed<Size>(() => this._field?.size() ?? this._config.size);

    /** Classes of the host, which say who draws its box. */
    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-native-select',
            modifiers: [this._group ? 'bare' : 'boxed', !this._group && this.size()]
        })
    );

    constructor() {
        // A group round the select draws its box and answers to the field for it.
        this._group = connectToInputGroup(this);
        this._field = this._group ? null : connectToField(this);
        inject(StylesRegistry).register(_NativeSelectStylesLoader);
        afterEveryRender({
            write: () => {
                const disabled = this.disabled();
                if (this.element.disabled !== disabled) this.element.disabled = disabled;
                // Not every browser sends `blur` to a focused select as it is disabled.
                if (disabled) this._focused.set(false);
            },
            read: () => {
                this._sync();
            }
        });
    }

    /**
     * Focuses the select.
     * @param options How the browser focuses it, such as `{ preventScroll: true }`.
     */
    focus(options?: FocusOptions): void {
        this.element.focus(options);
    }

    /** Reads the element's state and its form's. */
    protected _sync(): void {
        this._form.sync();
        const { element } = this;
        // A list box always shows its rows.
        const list = element.multiple || element.size > 1;
        this._blank.set(!list && !element.selectedOptions[0]?.label.trim());
        this._nativeRequired.set(element.required);
    }
}
