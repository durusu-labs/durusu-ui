import { defineConfig } from '@durusu/base/config';
import { Orientation } from '@durusu/ui/common';
import { StepperLabelPosition, StepperRenderMode } from './stepper-types';

/** Object that can be used to configure the default options for steppers. */
export interface StepperConfig {
    /** Orientation of a stepper. Defaults to `'horizontal'`. */
    orientation: Orientation;

    /** Position of a horizontal stepper's labels. Defaults to `'end'`. */
    labelPosition: StepperLabelPosition;

    /** When a step's panel is built. Defaults to `'lazy'`. */
    renderMode: StepperRenderMode;

    /** Whether each step must be done before the next opens. Defaults to `true`. */
    linear: boolean;
}

/** Text used by steppers, provided separately for localization. */
export interface StepperLabels {
    /** Text under an optional step's label. Defaults to `'Optional'`. */
    optional: string;

    /** Said of a step that is done. Defaults to `'completed'`. */
    completed: string;

    /** Said of a done step that can be opened again. Defaults to `'can be changed'`. */
    editable: string;

    /** Said of a step with an error. Defaults to `'has an error'`. */
    error: string;

    /** Said of a step that can't be opened yet. Defaults to `'not available yet'`. */
    unavailable: string;

    /** Where a step stands, from 1. Defaults to `` `Step ${position} of ${total}` ``. */
    position: (position: number, total: number) => string;
}

/** Config definition for the stepper. */
const stepperConfig = defineConfig<StepperConfig>('StepperConfig', {
    orientation: 'horizontal',
    labelPosition: 'end',
    renderMode: 'lazy',
    linear: true
});

/** Label definition for the stepper. */
const stepperLabels = defineConfig<StepperLabels>('StepperLabels', {
    optional: 'Optional',
    completed: 'completed',
    editable: 'can be changed',
    error: 'has an error',
    unavailable: 'not available yet',
    position: (position, total) => `Step ${String(position)} of ${String(total)}`
});

/** Provides the default options for steppers. Nested providers merge with their parents. */
export const provideStepperConfig = stepperConfig.provide;

/** Provides the stepper labels. Nested providers merge with their parents. */
export const provideStepperLabels = stepperLabels.provide;

/**
 * Injects the current stepper config.
 * @docs-private
 */
export const injectStepperConfig = stepperConfig.inject;

/**
 * Injects the current stepper labels.
 * @docs-private
 */
export const injectStepperLabels = stepperLabels.inject;
