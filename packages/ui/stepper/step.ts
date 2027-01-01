import {
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChildren,
    effect,
    forwardRef,
    inject,
    input,
    signal,
    TemplateRef,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { AbstractControl } from '@angular/forms';
import { IdGenerator } from '@durusu/base/a11y';
import { valueOr } from '@durusu/base/utils';
import { StepContent, StepLabel } from './stepper-slots';
import { DURUSU_STEP, DURUSU_STEPPER, StepState } from './stepper-types';

/** Step of a stepper. The stepper draws its header and panel. */
@Component({
    selector: 'durusu-step',
    exportAs: 'durusuStep',
    template: '<ng-template #content><ng-content /></ng-template>',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    providers: [{ provide: DURUSU_STEP, useExisting: forwardRef(() => Step) }],
    host: { hidden: '' }
})
export class Step {
    /**
     * Stepper the step is in.
     * @docs-private
     */
    readonly _stepper = inject(DURUSU_STEPPER, { optional: true });

    /** Name of the step, shown in its header. */
    readonly label = input('', { transform: valueOr('') });

    /** Secondary line under the label. */
    readonly description = input('', { transform: valueOr('') });

    /** Whether the step is optional. */
    readonly optional = input(false, { transform: booleanAttribute });

    /** Whether a done step can be opened again in a linear stepper. */
    readonly editable = input(true, { transform: booleanAttribute });

    /** Whether the step is done, without a `stepControl`. */
    readonly completed = input(false, { transform: booleanAttribute });

    /** Whether the step shows an error, without a `stepControl`. */
    readonly errorState = input(false, { transform: booleanAttribute });

    /** Form of the step, which decides whether it is done or in error. */
    readonly stepControl = input<AbstractControl | null>(null);

    /** Whether the step can never be opened. */
    readonly disabled = input(false, { transform: booleanAttribute });

    /** State of the mark. Defaults to the one the stepper works out. */
    readonly state = input<StepState | null>(null);

    private readonly _id = inject(IdGenerator).nextId('duc-step');

    /** @docs-private */
    readonly _headerId = `${this._id}-header`;

    /** @docs-private */
    readonly _statusId = `${this._id}-status`;

    /** @docs-private */
    readonly _panelId = `${this._id}-panel`;

    /** Whether the form is valid or disabled. */
    private readonly _controlValid = signal(false);

    /**
     * Whether the form is invalid.
     * @docs-private
     */
    readonly _controlInvalid = signal(false);

    private readonly _implicitContent = viewChild.required<TemplateRef<unknown>>('content');

    // All descendants, filtered to its own, as a nested stepper's step has its own.
    private readonly _contentTemplates = contentChildren(StepContent, { descendants: true });
    private readonly _labelTemplates = contentChildren(StepLabel, { descendants: true });

    /**
     * Template of the panel.
     * @docs-private
     */
    readonly _content = computed(
        () =>
            this._contentTemplates().find(each => each._step === this)?.template ??
            this._implicitContent()
    );

    /**
     * Template of the label, if any.
     * @docs-private
     */
    readonly _labelTemplate = computed(
        () => this._labelTemplates().find(each => each._step === this)?.template ?? null
    );

    constructor() {
        // Mirrors the form's status into signals.
        effect(onCleanup => {
            const control = this.stepControl();
            if (!control) {
                this._controlValid.set(false);
                this._controlInvalid.set(false);
                return;
            }
            // A disabled form counts as valid.
            const sync = () => {
                this._controlValid.set(control.valid || control.disabled);
                this._controlInvalid.set(control.invalid);
            };
            sync();
            const subscription = control.statusChanges.subscribe(sync);
            onCleanup(() => subscription.unsubscribe());
        });
    }

    /**
     * Whether the step is done.
     * @docs-private
     */
    _isComplete(): boolean {
        return this.stepControl() ? this._controlValid() : this.completed() && !this.errorState();
    }

    /**
     * Marks the step's fields as touched.
     * @docs-private
     */
    _touchControl(): void {
        this.stepControl()?.markAllAsTouched();
    }
}
