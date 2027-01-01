import { defineConfig } from '@durusu/base/config';
import { ColorWithNeutral, Size } from '@durusu/ui/common';
import { SplitButtonAppearance } from './split-button-types';

/** Object that can be used to configure the default options for split buttons. */
export interface SplitButtonConfig {
    /** Appearance of a split button. Defaults to `'filled'`. */
    appearance: SplitButtonAppearance;

    /** Colour of a split button. Defaults to `'primary'`. */
    color: ColorWithNeutral;

    /** Size of a split button. Defaults to `'medium'`. */
    size: Size;

    /** Whether a disabled split button stays focusable and hoverable. Defaults to `false`. */
    disabledInteractive: boolean;

    /** Accessible name of the menu button. Defaults to `'More options'`. */
    menuLabel: string;
}

/** Config definition for the split button. */
const splitButtonConfig = defineConfig<SplitButtonConfig>('SplitButtonConfig', {
    appearance: 'filled',
    color: 'primary',
    size: 'medium',
    disabledInteractive: false,
    menuLabel: 'More options'
});

/**
 * Provides the default options for split buttons. Nested providers merge with their parents.
 */
export const provideSplitButtonConfig = splitButtonConfig.provide;

/**
 * Injects the current split button config.
 * @docs-private
 */
export const injectSplitButtonConfig = splitButtonConfig.inject;
