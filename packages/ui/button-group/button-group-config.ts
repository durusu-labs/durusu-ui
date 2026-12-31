import { defineConfig } from '@durusu/base/config';
import { Size } from '@durusu/ui/common';
import { ButtonGroupAppearance } from './button-group-types';

/** Object that can be used to configure the default options for button groups. */
export interface ButtonGroupConfig {
    /** Appearance of a group's buttons. Defaults to `'outlined'`. */
    appearance: ButtonGroupAppearance;

    /** Size of a group's buttons. Defaults to `'medium'`. */
    size: Size;
}

/** Config definition for button groups. */
const buttonGroupConfig = defineConfig<ButtonGroupConfig>('ButtonGroupConfig', {
    appearance: 'outlined',
    size: 'medium'
});

/** Provides the default options for button groups. Nested providers merge with their parents. */
export const provideButtonGroupConfig = buttonGroupConfig.provide;

/**
 * Injects the current button group config.
 * @docs-private
 */
export const injectButtonGroupConfig = buttonGroupConfig.inject;
