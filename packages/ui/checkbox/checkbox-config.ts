import { defineConfig } from '@durusu/base/config';
import { CheckboxClickAction } from './checkbox-types';

/** Object that can be used to configure the default options for the checkbox. */
export interface CheckboxConfig {
    /** Whether disabled checkboxes stay focusable, using `aria-disabled`. */
    disabledInteractive: boolean;

    /** Behaviour of a click or Space: `'toggle'`, or `'noop'` when the owner decides. */
    clickAction: CheckboxClickAction;
}

/** Config definition for the checkbox. */
const checkboxConfig = defineConfig<CheckboxConfig>('CheckboxConfig', {
    disabledInteractive: false,
    clickAction: 'toggle'
});

/** Provides the default options for the checkbox. Nested providers merge with their parents. */
export const provideCheckboxConfig = checkboxConfig.provide;

/**
 * Injects the current checkbox config.
 * @docs-private
 */
export const injectCheckboxConfig = checkboxConfig.inject;
