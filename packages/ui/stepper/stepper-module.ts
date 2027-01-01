import { NgModule } from '@angular/core';
import { Step } from './step';
import { Stepper } from './stepper';
import { StepContent, StepLabel, StepperIcon, StepperNext, StepperPrevious } from './stepper-slots';
import { StepActions } from './step-actions';

/** Module that provides the stepper. */
@NgModule({
    imports: [
        Stepper,
        Step,
        StepLabel,
        StepContent,
        StepperIcon,
        StepperNext,
        StepperPrevious,
        StepActions
    ],
    exports: [
        Stepper,
        Step,
        StepLabel,
        StepContent,
        StepperIcon,
        StepperNext,
        StepperPrevious,
        StepActions
    ]
})
export class StepperModule {}
