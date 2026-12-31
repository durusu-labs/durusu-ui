import { defineConfig } from '@durusu/base/config';
import { AlertAppearance, AlertColor } from './alert-types';

/** Object that can be used to configure the default options for alerts. */
export interface AlertConfig {
    /** Color of an alert. */
    color: AlertColor;

    /** Appearance of an alert. */
    appearance: AlertAppearance;

    /** Whether alerts show their icon. */
    icon: boolean;

    /** Whether alerts show a dismiss button. */
    dismissible: boolean;

    /** Accessible label of the dismiss button. */
    dismissLabel: string;
}

/** Alert configuration. */
const alertConfig = defineConfig<AlertConfig>('AlertConfig', {
    color: 'neutral',
    appearance: 'tonal',
    icon: true,
    dismissible: false,
    dismissLabel: 'Dismiss'
});

/** Provides the default options for alerts. Nested providers merge with their parents. */
export const provideAlertConfig = alertConfig.provide;

/**
 * Injects the current alert config.
 * @docs-private
 */
export const injectAlertConfig = alertConfig.inject;
