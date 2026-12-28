import { defineConfig } from '@durusu/base/config';
import { ControlError } from '@durusu/base/forms';
import { Size } from '@durusu/ui/common';
import { FieldLabelPosition, FieldSubscriptSizing } from './field-types';

/** Validation error a control reports. */
export type { ControlError };

/** Message for one kind of validation error: its text, or a function that builds it. */
export type FieldErrorMessage = string | ((error: ControlError) => string);

/** Object that can be used to configure the default options for fields. */
export interface FieldConfig {
    /** Position of a field's label. Defaults to `'above'`. */
    labelPosition: FieldLabelPosition;

    /** Sizing of the line under a control's box. Defaults to `'fixed'`. */
    subscriptSizing: FieldSubscriptSizing;

    /** Size of the box of a field's control, which matches a button of the same size. Defaults to `'medium'`. */
    size: Size;

    /** Whether to draw the asterisk that marks a required control. Defaults to `true`. */
    showRequiredMarker: boolean;

    /** Messages for each kind of validation error, such as `{ required: 'Enter your name.' }`. */
    errorMessages: Readonly<Record<string, FieldErrorMessage>>;
}

/** Config definition for fields. */
const fieldConfig = defineConfig<FieldConfig>('FieldConfig', {
    labelPosition: 'above',
    subscriptSizing: 'fixed',
    size: 'medium',
    showRequiredMarker: true,
    errorMessages: {}
});

/** Provides the default options for fields. Nested providers merge with their parents. */
export const provideFieldConfig = fieldConfig.provide;

/** 
 * Injects the current field config. 
 * @docs-private 
 */
export const injectFieldConfig = fieldConfig.inject;
