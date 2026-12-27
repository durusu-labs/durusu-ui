import { defineConfig } from '@durusu/base/config';
import { Size } from '@durusu/ui/common';

/** Object that can be used to configure the default options for the toggle button. */
export interface ToggleButtonConfig {
    /** Size of the toggle buttons. Defaults to `'medium'`. */
    size: Size;

    /** Whether selected toggles in a group show a checkmark. Defaults to `false`. */
    showCheckmark: boolean;

    /** Whether disabled toggles stay focusable and hoverable. Defaults to `false`. */
    disabledInteractive: boolean;

    /** Whether the arrow keys select in a single-selection group. Defaults to `true`. */
    selectionFollowsFocus: boolean;
}

/** Config definition for the toggle button. */
const toggleButtonConfig = defineConfig<ToggleButtonConfig>('ToggleButtonConfig', {
    size: 'medium',
    showCheckmark: false,
    disabledInteractive: false,
    selectionFollowsFocus: true
});

/**
 * Provides the default options for the toggle button.
 * Nested providers merge with their parents.
 */
export const provideToggleButtonConfig = toggleButtonConfig.provide;

/**
 * Injects the current toggle button config.
 * @docs-private
 */
export const injectToggleButtonConfig = toggleButtonConfig.inject;
