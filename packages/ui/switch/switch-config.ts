import { defineConfig } from '@durusu/base/config';
import { SwitchClickAction } from './switch-types';

/** Object that can be used to configure the default options for the switch. */
export interface SwitchConfig {
    /** Whether disabled switches stay focusable and hoverable. Defaults to `false`. */
    disabledInteractive: boolean;

    /** Action on click, Space or Enter. Defaults to `'toggle'`. */
    clickAction: SwitchClickAction;
}

/** Config definition for the switch. */
const switchConfig = defineConfig<SwitchConfig>('SwitchConfig', {
    disabledInteractive: false,
    clickAction: 'toggle'
});

/**
 * Provides the default options for the switch. Nested providers merge with their
 * parents.
 */
export const provideSwitchConfig = switchConfig.provide;

/**
 * Injects the current switch config.
 * @docs-private
 */
export const injectSwitchConfig = switchConfig.inject;
