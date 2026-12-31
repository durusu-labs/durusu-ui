import { NgTemplateOutlet } from '@angular/common';
import {
    afterEveryRender,
    AfterViewInit,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChildren,
    ElementRef,
    forwardRef,
    inject,
    input,
    isDevMode,
    signal,
    ViewEncapsulation
} from '@angular/core';
import { IdGenerator, LiveAnnouncer } from '@durusu/base/a11y';
import { devWarning, optionalBooleanAttribute, StylesRegistry } from '@durusu/base/utils';
import { classMap, Size } from '@durusu/ui/common';
import { FieldError } from './error';
import { injectFieldConfig } from './field-config';
import { BoxedFieldControl, DURUSU_FIELD, FieldControl, FieldHost } from './field-control';
import {
    duplicateLabelError,
    extraControlWarning,
    unmatchedInputError,
    unmatchedLabelWarning
} from './field-errors';
import { FieldGroup } from './field-group';
import { fieldMessages } from './field-messages';
import { _FieldStylesLoader } from './field-styles-loader';
import { FieldLabelPosition, FieldSubscriptSizing } from './field-types';
import { FieldHint } from './hint';
import { FieldLabel } from './label';

/** Whether a control draws a box. */
function isBoxed(
    control: FieldControl | BoxedFieldControl | undefined
): control is BoxedFieldControl {
    return control?.boxed === true;
}

/** Component that labels a control and describes it with hints and errors. */
@Component({
    selector: 'durusu-field',
    exportAs: 'durusuField',
    templateUrl: './field.html',
    imports: [NgTemplateOutlet],
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    providers: [{ provide: DURUSU_FIELD, useExisting: forwardRef(() => Field) }],
    host: { '[class]': '_hostClasses()' }
})
export class Field implements FieldHost, AfterViewInit {
    private readonly _config = injectFieldConfig();
    private readonly _group = inject(FieldGroup, { optional: true });
    private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _styles = inject(StylesRegistry);
    private readonly _announcer = inject(LiveAnnouncer);

    /** Position of the label. Defaults to the field group's, then the config's value. */
    readonly labelPosition = input<FieldLabelPosition>();

    /** Sizing of the line under the control's box. Defaults to the config's value. */
    readonly subscriptSizing = input<FieldSubscriptSizing>();

    /** Size of the control's box, which matches a button of the same size. Defaults to the config's value. */
    readonly size = input<Size>();

    /**
     * Implemented as part of `FieldHost`.
     * @docs-private
     */
    readonly boxSize = computed<Size>(() => this.size() ?? this._config.size);

    /** Whether to draw the required marker. Defaults to the config's value. */
    readonly showRequiredMarker = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { transform: optionalBooleanAttribute }
    );

    private readonly _controls = signal<readonly (FieldControl | BoxedFieldControl)[]>([]);
    // A label written in a box inside the field, such as an input group's, is the field's too.
    private readonly _labels = contentChildren(FieldLabel, { descendants: true });
    private readonly _hints = contentChildren(FieldHint);
    private readonly _errors = contentChildren(FieldError);

    /** The control the field labels: the first boxed one, else the first that connected. */
    readonly control = computed<FieldControl | BoxedFieldControl | undefined>(() => {
        const controls = this._controls();
        return controls.find(isBoxed) ?? controls[0];
    });

    /** The control, when it draws a box. */
    private readonly _boxed = computed(() => {
        const control = this.control();
        return isBoxed(control) ? control : null;
    });

    /** The field as its labels know it. Typed here, so that telling labels apart reads no type back. */
    private readonly _self: FieldHost = this;

    /** The field's own labels, leaving out those of a field inside it. */
    private readonly _ownLabels = computed<readonly FieldLabel[]>(() =>
        this._labels().filter(label => label._belongsTo(this._self))
    );

    /** The field's label, if it has one. */
    protected readonly _label = computed<FieldLabel | undefined>(() => this._ownLabels()[0]);

    /** The label, when the field places it: one written in a box floats there instead. */
    private readonly _placedLabel = computed(() => {
        const label = this._label();
        return label && !label.box ? label : undefined;
    });

    /** ID of the error that the field words from the `errorMessages` config. */
    protected readonly _messageId = inject(IdGenerator).nextId('duc-field-message');

    private readonly _messages = fieldMessages(
        this.control,
        this._hints,
        this._errors,
        this._messageId
    );

    /** Message for the control's first error, used when no `<durusu-error>` is given. */
    protected readonly _message = this._messages.message;

    /** Whether the errors replace the hints. */
    protected readonly _showErrors = this._messages.showErrors;

    /** Whether the control draws its own box, which then fills the field. */
    protected readonly _ownBox = computed(() => this._boxed() !== null);

    /** Whether there is a hint, an error or a count to show under the control. */
    protected readonly _hasMessages = computed(
        () => this._showErrors() || this._hints().length > 0 || this._characterCount() !== null
    );

    /** The errors last on screen, so that the same ones are announced once. */
    private _shownErrors: string | null = null;

    /** IDs of the hints or, while errors are shown, of the errors. */
    readonly describedBy = this._messages.describedBy;

    /** The box of the field's control, which a panel opens against, or `null` with no box. */
    readonly box = computed(() => this._boxed()?.boxElement ?? null);

    /** ID of the field's label, or `null` when it has none. */
    readonly labelId = computed<string | null>(() => this._label()?.id() ?? null);

    /** ID of the control that the label's `for` points at, when the control is labelable. */
    readonly labelFor = computed(() => {
        const control = this.control();
        return control?.labelable ? control.id() : null;
    });

    /** The label's place in effect. */
    private readonly _placement = computed<FieldLabelPosition>(
        () => this.labelPosition() ?? this._group?.labelPosition() ?? this._config.labelPosition
    );

    /** The control's character count, as the line under the box shows it. */
    protected readonly _characterCount = computed(() => {
        const count = this._boxed()?.characterCount?.();
        if (!count) return null;
        const length = String(count.length);
        return count.max === null ? length : `${length} / ${String(count.max)}`;
    });

    /** Classes of the host, which carry the field's state to its stylesheets. */
    protected readonly _hostClasses = computed(() => {
        const control = this.control();
        const boxed = this._boxed();
        const placement = this._placement();
        const hasLabel = !!this._placedLabel();
        const required =
            hasLabel &&
            control?.required() &&
            (this.showRequiredMarker() ?? this._config.showRequiredMarker);
        const shared = [
            hasLabel && placement === 'start' && 'label-start',
            control?.errorState() && 'invalid',
            control?.disabled() && 'disabled',
            required && 'required'
        ];
        if (!boxed) return classMap({ block: 'duc-field', modifiers: shared });
        return classMap({
            block: 'duc-field',
            modifiers: [
                ...shared,
                'own-box',
                boxed.size?.() ?? this.boxSize(),
                (this.subscriptSizing() ?? this._config.subscriptSizing) === 'dynamic' &&
                    'subscript-dynamic'
            ]
        });
    });

    constructor() {
        this._styles.register(_FieldStylesLoader);
        // The errors are in the DOM only while shown,
        // so they are announced rather than left to a live region,
        // which screen readers often skip when it appears with its text.
        afterEveryRender({ read: () => this._announceErrors() });
    }

    /** Announces the errors that have just appeared or changed. */
    private _announceErrors(): void {
        const errors = this._showErrors()
            ? (this._host
                  .querySelector(':scope > .duc-field__messages > .duc-field__errors')
                  ?.textContent?.trim() ?? '')
            : '';
        const before = this._shownErrors;
        this._shownErrors = errors;
        // Errors that are there from the first render are read with the control, as a hint is.
        if (before !== null && errors && errors !== before) void this._announcer.announce(errors);
    }

    ngAfterViewInit(): void {
        // Once the view and its projected content are in, so the DOM can be searched.
        if (!isDevMode()) return;
        if (this._ownLabels().length > 1) throw duplicateLabelError();
        if (this._ownLabels().length === 0 && this._holds('label[fieldlabel]')) {
            devWarning(unmatchedLabelWarning());
        }
        if (!this.control() && this._holds('[durusuinput]')) throw unmatchedInputError();
    }

    /** Whether the field itself, rather than a field in it, holds an element. */
    private _holds(selector: string): boolean {
        return Array.from(this._host.querySelectorAll(selector)).some(
            element => element.closest('durusu-field') === this._host
        );
    }

    /**
     * Implemented as part of `FieldHost`.
     * @docs-private
     */
    connect(control: FieldControl | BoxedFieldControl): void {
        this._controls.update(controls => [...controls, control]);
        if (
            isDevMode() &&
            !isBoxed(control) &&
            this._controls().filter(each => !isBoxed(each)).length === 2 &&
            !this._controls().some(isBoxed)
        ) {
            devWarning(extraControlWarning());
        }
    }

    /**
     * Implemented as part of `FieldHost`.
     * @docs-private
     */
    disconnect(control: FieldControl | BoxedFieldControl): void {
        this._controls.update(controls => controls.filter(each => each !== control));
    }

    /**
     * Implemented as part of `FieldHost`.
     * @docs-private
     */
    focusControl(): void {
        const control = this.control();
        if (control && !control.disabled()) control.focus?.();
    }
}
