import { defineConfig } from '@durusu/base/config';

/** The state of a control that a rule for showing errors reads. */
export interface ErrorStateContext {
    /** Whether the control is invalid. */
    readonly invalid: boolean;
    /** Whether the control has lost focus at least once. */
    readonly touched: boolean;
    /** Whether the control's value has changed at least once. */
    readonly dirty: boolean;
    /** Whether the form is submitted, until `resetForm()` or a reset of the `<form>`. */
    readonly submitted: boolean;
}

/**
 * When an invalid control shows its errors: once `'touched'`, once `'dirty'`, or once
 * `'submitted'`. Every rule also shows them after submit. A function decides on its own.
 */
export type ShowErrors =
    'touched' | 'dirty' | 'submitted' | ((context: ErrorStateContext) => boolean);

/** Options for the forms behaviour of every control. */
export interface FormsConfig {
    /** When an invalid control shows its errors, unless its input or config says otherwise. */
    showErrors: ShowErrors;
}

/** The forms options with their defaults. */
const formsConfig = defineConfig<FormsConfig>('FormsConfig', {
    showErrors: 'touched'
});

/** Configures the forms behaviour of every control in this injector and below. */
export const provideFormsConfig = formsConfig.provide;

/**
 * Gets the forms options for the current injection context.
 * @docs-private
 */
export const injectFormsConfig = formsConfig.inject;
