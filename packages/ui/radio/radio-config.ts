import { defineConfig } from '@durusu/base/config';

/** Object that can be used to configure the default options for the radio button. */
export interface RadioConfig {
    /** Whether disabled buttons stay focusable and hoverable, with `aria-disabled`. */
    disabledInteractive: boolean;
}

/** Config definition for the radio button. */
const radioConfig = defineConfig<RadioConfig>('RadioConfig', {
    disabledInteractive: false
});

/** Provides the default options for the radio button. Nested providers merge with their parents. */
export const provideRadioConfig = radioConfig.provide;

/**
 * Injects the current radio config.
 * @docs-private
 */
export const injectRadioConfig = radioConfig.inject;
