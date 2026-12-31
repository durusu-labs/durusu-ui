import { resetInvalidNumbers, defineConfig } from '@durusu/base/config';

/** Object that can be used to configure the app's ripples. */
export interface RippleConfig {
    /** Whether ripples are drawn. Off by default, costing nothing until on. */
    enabled: boolean;

    /** Duration in milliseconds of a ripple's growth. Defaults to `225`. */
    enterDuration: number;

    /** Duration in milliseconds of a ripple's fade after release. Defaults to `150`. */
    exitDuration: number;

    /** Delay in milliseconds before a touch ripples. A finger that moves first is scrolling. */
    touchDelay: number;
}

/** Default ripple settings. */
const RIPPLE_CONFIG_DEFAULTS: RippleConfig = {
    enabled: false,
    enterDuration: 225,
    exitDuration: 150,
    touchDelay: 75
};

/** Prefix of the ripple's config warnings. */
const WARNING_PREFIX = 'durusuRipple';

/** Validates a merged ripple config, replacing a duration that isn't a number of 0 or more. */
function checkRippleConfig(config: RippleConfig): RippleConfig {
    return resetInvalidNumbers(
        config,
        ['enterDuration', 'exitDuration', 'touchDelay'],
        RIPPLE_CONFIG_DEFAULTS,
        WARNING_PREFIX
    );
}

/** Config definition for the ripple. */
const rippleConfig = defineConfig<RippleConfig>(
    'RippleConfig',
    RIPPLE_CONFIG_DEFAULTS,
    checkRippleConfig
);

/** Provides the app's ripple options. Only application-level providers are read. */
export const provideRippleConfig = rippleConfig.provide;

/**
 * Injects the current ripple config.
 * @docs-private
 */
export const injectRippleConfig = rippleConfig.inject;
