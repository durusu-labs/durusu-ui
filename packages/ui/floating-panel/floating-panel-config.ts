import { defineConfig } from '@durusu/base/config';
import { FloatingPanelSize } from './floating-panel-types';

/** Object that can be used to configure the default options for floating panels. */
export interface FloatingPanelConfig {
    /** Size a panel opens with. Defaults to 360 by 280 pixels. */
    size: FloatingPanelSize;

    /** Smallest size a panel is resized to. Defaults to 200 by 120 pixels. */
    minSize: FloatingPanelSize;

    /** Whether panels move by their title bar. Defaults to `true`. */
    draggable: boolean;

    /** Whether panels are resized from their edges and corners. Defaults to `true`. */
    resizable: boolean;

    /** Whether Escape, pressed inside a panel, closes it. Defaults to `false`. */
    closeOnEscape: boolean;

    /** Whether focus returns to where it was when a panel closes. Defaults to `true`. */
    restoreFocus: boolean;

    /** Classes added to the overlay pane, as a theming scope. */
    panelClass: string | readonly string[];
}

/** Config definition for floating panels. */
const floatingPanelConfig = defineConfig<FloatingPanelConfig>('FloatingPanelConfig', {
    size: { width: 360, height: 280 },
    minSize: { width: 200, height: 120 },
    draggable: true,
    resizable: true,
    closeOnEscape: false,
    restoreFocus: true,
    panelClass: []
});

/** Provides the default options for floating panels. Nested providers merge with their parents. */
export const provideFloatingPanelConfig = floatingPanelConfig.provide;

/**
 * Injects the current floating panel config.
 * @docs-private
 */
export const injectFloatingPanelConfig = floatingPanelConfig.inject;

/** Text used by floating panels, provided separately for localization. */
export interface FloatingPanelLabels {
    /** Accessible name of the minimize button. Defaults to `'Minimize'`. */
    minimize: string;

    /** Accessible name of the maximize button. Defaults to `'Maximize'`. */
    maximize: string;

    /** Accessible name of the button that gives back the panel's own size. */
    restore: string;

    /** Accessible name of the close button. Defaults to `'Close'`. */
    close: string;
}

/** Label definition for floating panels. */
const floatingPanelLabels = defineConfig<FloatingPanelLabels>('FloatingPanelLabels', {
    minimize: 'Minimize',
    maximize: 'Maximize',
    restore: 'Restore',
    close: 'Close'
});

/** Provides the floating panel labels. Nested providers merge with their parents. */
export const provideFloatingPanelLabels = floatingPanelLabels.provide;

/**
 * Injects the current floating panel labels.
 * @docs-private
 */
export const injectFloatingPanelLabels = floatingPanelLabels.inject;
