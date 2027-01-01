import { defineConfig } from '@durusu/base/config';
import { ShowErrors } from '@durusu/base/forms';
import { Size } from '@durusu/ui/common';

/** Object that can be used to configure the default options for inputs. */
export interface InputConfig {
    /** Whether a disabled input stays focusable, marked `aria-disabled`. Defaults to `false`. */
    disabledInteractive: boolean;

    /** When an invalid input shows its errors. Defaults to the forms config's. */
    showErrors: ShowErrors | undefined;

    /** Size of the box an input draws when it stands alone. Defaults to `'medium'`. */
    size: Size;
}

/** Config definition for inputs. */
const inputConfig = defineConfig<InputConfig>('InputConfig', {
    disabledInteractive: false,
    showErrors: undefined,
    size: 'medium'
});

/** Provides the default options for inputs. Nested providers merge with their parents. */
export const provideInputConfig = inputConfig.provide;

/**
 * Injects the current input config.
 * @docs-private
 */
export const injectInputConfig = inputConfig.inject;

/** Text used by inputs, provided separately for localization. */
export interface InputLabels {
    /** Accessible name of the button that clears an input. Defaults to `'Clear'`. */
    clear: string;

    /** Accessible name of the password toggle. Defaults to `'Show password'`. */
    showPassword: string;
}

/** Label definition for inputs. */
const inputLabels = defineConfig<InputLabels>('InputLabels', {
    clear: 'Clear',
    showPassword: 'Show password'
});

/** Provides the input labels. Nested providers merge with their parents. */
export const provideInputLabels = inputLabels.provide;

/**
 * Injects the current input labels.
 * @docs-private
 */
export const injectInputLabels = inputLabels.inject;
