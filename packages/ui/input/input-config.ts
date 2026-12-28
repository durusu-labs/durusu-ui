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

    /** Accessible name of the button that clears an input. Defaults to `'Clear'`. */
    clearLabel: string;

    /** Accessible name of the password toggle. Defaults to `'Show password'`. */
    showPasswordLabel: string;
}

/** Config definition for inputs. */
const inputConfig = defineConfig<InputConfig>('InputConfig', {
    disabledInteractive: false,
    showErrors: undefined,
    size: 'medium',
    clearLabel: 'Clear',
    showPasswordLabel: 'Show password'
});

/** Provides the default options for inputs. Nested providers merge with their parents. */
export const provideInputConfig = inputConfig.provide;

/** 
 * Injects the current input config. 
 * @docs-private 
 */
export const injectInputConfig = inputConfig.inject;
