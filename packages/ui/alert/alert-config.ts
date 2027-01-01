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
}

/** Alert configuration. */
const alertConfig = defineConfig<AlertConfig>('AlertConfig', {
    color: 'neutral',
    appearance: 'tonal',
    icon: true,
    dismissible: false
});

/** Provides the default options for alerts. Nested providers merge with their parents. */
export const provideAlertConfig = alertConfig.provide;

/**
 * Injects the current alert config.
 * @docs-private
 */
export const injectAlertConfig = alertConfig.inject;

/** Text used by alerts, provided separately for localization. */
export interface AlertLabels {
    /** Accessible name of the dismiss button. Defaults to `'Dismiss'`. */
    dismiss: string;
}

/** Label definition for alerts. */
const alertLabels = defineConfig<AlertLabels>('AlertLabels', {
    dismiss: 'Dismiss'
});

/** Provides the alert labels. Nested providers merge with their parents. */
export const provideAlertLabels = alertLabels.provide;

/**
 * Injects the current alert labels.
 * @docs-private
 */
export const injectAlertLabels = alertLabels.inject;
