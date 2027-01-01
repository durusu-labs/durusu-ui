import { InjectionToken } from '@angular/core';
import { Step } from './step';

/** Possible positions of a horizontal stepper's labels: beside the mark, or under it. */
export type StepperLabelPosition = 'end' | 'bottom';

/** Possible times a step's panel is built: when it first opens, or all at once. */
export type StepperRenderMode = 'lazy' | 'eager';

/** Possible states of a step's mark. */
export type StepState = 'number' | 'edit' | 'done' | 'error';

/** Event emitted when the selected step changes. */
export interface StepperSelectionChange {
    /** Index of the opened step. */
    readonly selectedIndex: number;

    /** Index of the step left. */
    readonly previouslySelectedIndex: number;

    /** Opened step. */
    readonly selectedStep: Step;

    /** Step left, if it is still in the stepper. */
    readonly previouslySelectedStep: Step | null;
}

/** Context of an `ng-template[stepperIcon]`. */
export interface StepperIconContext {
    /** Index of the step. */
    readonly $implicit: number;

    /** Index of the step. */
    readonly index: number;

    /** Whether the step is open. */
    readonly active: boolean;

    /** Whether the step is optional. */
    readonly optional: boolean;
}

/**
 * Stepper API that steps and the Next and Previous buttons use.
 * @docs-private
 */
export interface StepperRef {
    /** Goes to the next step, by the stepper's rules. */
    next(): void;

    /** Goes back to the nearest step before that can be opened. */
    previous(): void;
}

/**
 * Injection token for the stepper a step is in.
 * @docs-private
 */
export const DURUSU_STEPPER = new InjectionToken<StepperRef>('DurusuStepper');

/**
 * Injection token for the step a template is in.
 * @docs-private
 */
export const DURUSU_STEP = new InjectionToken<Step>('DurusuStep');
