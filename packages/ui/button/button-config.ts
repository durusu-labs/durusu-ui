import { defineConfig } from '@durusu/base/config';
import { ColorWithNeutral, Size } from '@durusu/ui/common';
import { ButtonAppearance } from './button-types';

/** Options shared by the button, icon button and FAB. */
export interface ButtonBaseConfig {
    /** Color of the button. */
    color: ColorWithNeutral;

    /** Size of the button. */
    size: Size;

    /** Whether disabled buttons stay focusable with `aria-disabled`. */
    disabledInteractive: boolean;
}

/** Object that can be used to configure the default options for buttons. */
export interface ButtonConfig extends ButtonBaseConfig {
    /** Appearance of a button without one. */
    appearance: ButtonAppearance;
}

/** Object that can be used to configure the default options for icon buttons. */
export interface IconButtonConfig extends ButtonBaseConfig {
    /** Appearance of an icon button without one. */
    appearance: ButtonAppearance;
}

/** Object that can be used to configure the default options for FABs. */
export type FabConfig = ButtonBaseConfig;

const BASE_DEFAULTS: ButtonBaseConfig = {
    color: 'primary',
    size: 'medium',
    disabledInteractive: false
};

const buttonConfig = defineConfig<ButtonConfig>('ButtonConfig', {
    ...BASE_DEFAULTS,
    appearance: 'filled'
});

const iconButtonConfig = defineConfig<IconButtonConfig>('IconButtonConfig', {
    ...BASE_DEFAULTS,
    appearance: 'text'
});

const fabConfig = defineConfig<FabConfig>('FabConfig', BASE_DEFAULTS);

/** Provides the default options for buttons. Nested providers merge with their parents. */
export const provideButtonConfig = buttonConfig.provide;

/** Provides the default options for icon buttons. */
export const provideIconButtonConfig = iconButtonConfig.provide;

/** Provides the default options for FABs. */
export const provideFabConfig = fabConfig.provide;

/**
 * Injects the current button config.
 * @docs-private
 */
export const injectButtonConfig = buttonConfig.inject;

/**
 * Injects the current icon button config.
 * @docs-private
 */
export const injectIconButtonConfig = iconButtonConfig.inject;

/**
 * Injects the current FAB config.
 * @docs-private
 */
export const injectFabConfig = fabConfig.inject;
