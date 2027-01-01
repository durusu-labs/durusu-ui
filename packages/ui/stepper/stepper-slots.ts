import { Directive, inject, input, TemplateRef } from '@angular/core';
import { DURUSU_STEP, DURUSU_STEPPER, StepperIconContext, StepState } from './stepper-types';

/** Template for a step's label in its header. The step's `label` still names it. */
@Directive({
    selector: 'ng-template[stepLabel]'
})
export class StepLabel {
    /** @docs-private */
    readonly template = inject<TemplateRef<unknown>>(TemplateRef);

    /**
     * Step the template is in.
     * @docs-private
     */
    readonly _step = inject(DURUSU_STEP, { optional: true });
}

/** Template for a step's panel, built when the step first opens. */
@Directive({
    selector: 'ng-template[stepContent]'
})
export class StepContent {
    /** @docs-private */
    readonly template = inject<TemplateRef<unknown>>(TemplateRef);

    /**
     * Step the template is in.
     * @docs-private
     */
    readonly _step = inject(DURUSU_STEP, { optional: true });
}

/** Template for the mark of one step state. */
@Directive({
    selector: 'ng-template[stepperIcon]'
})
export class StepperIcon {
    /** @docs-private */
    readonly template = inject<TemplateRef<StepperIconContext>>(TemplateRef);

    /** State the template draws. */
    readonly state = input.required<StepState>({ alias: 'stepperIcon' });

    /**
     * Stepper the template is in.
     * @docs-private
     */
    readonly _stepper = inject(DURUSU_STEPPER, { optional: true });

    static ngTemplateContextGuard(
        _directive: StepperIcon,
        _context: unknown
    ): _context is StepperIconContext {
        return true;
    }
}

/** Button that goes to the next step, by the stepper's rules. */
@Directive({
    selector: 'button[stepperNext]',
    host: { type: 'button', '(click)': '_stepper.next()' }
})
export class StepperNext {
    /** @docs-private */
    protected readonly _stepper = inject(DURUSU_STEPPER);
}

/** Button that goes back to the nearest step before that can be opened. */
@Directive({
    selector: 'button[stepperPrevious]',
    host: { type: 'button', '(click)': '_stepper.previous()' }
})
export class StepperPrevious {
    /** @docs-private */
    protected readonly _stepper = inject(DURUSU_STEPPER);
}
