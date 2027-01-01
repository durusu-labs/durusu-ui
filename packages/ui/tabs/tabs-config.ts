import { defineConfig } from '@durusu/base/config';
import { Orientation } from '@durusu/ui/common';
import { TabsActivation, TabsAlign, TabsRenderMode } from './tabs-types';

/** Object that can be used to configure the default options for the tabs. */
export interface TabsConfig {
    /** Orientation of a tab group. Defaults to `'horizontal'`. */
    orientation: Orientation;

    /** Alignment of the tabs along the bar. Defaults to `'start'`. */
    align: TabsAlign;

    /** Whether the arrow keys select tabs in a group. Defaults to `'automatic'`. */
    activation: TabsActivation;

    /** When a group builds its panels. Defaults to `'lazy'`. */
    renderMode: TabsRenderMode;
}

/** Text used by the tabs, provided separately for localization. */
export interface TabsLabels {
    /** Label of the scroll-back button. Defaults to `'Scroll tabs back'`. */
    scrollBackward: string;

    /** Label of the scroll-forward button. Defaults to `'Scroll tabs forward'`. */
    scrollForward: string;
}

/** Config definition for the tabs. */
const tabsConfig = defineConfig<TabsConfig>('TabsConfig', {
    orientation: 'horizontal',
    align: 'start',
    activation: 'automatic',
    renderMode: 'lazy'
});

/** Label definition for the tabs. */
const tabsLabels = defineConfig<TabsLabels>('TabsLabels', {
    scrollBackward: 'Scroll tabs back',
    scrollForward: 'Scroll tabs forward'
});

/** Provides the default options for the tabs. Nested providers merge with their parents. */
export const provideTabsConfig = tabsConfig.provide;

/** Provides the tabs labels. Nested providers merge with their parents. */
export const provideTabsLabels = tabsLabels.provide;

/**
 * Injects the current tabs config.
 * @docs-private
 */
export const injectTabsConfig = tabsConfig.inject;

/**
 * Injects the current tabs labels.
 * @docs-private
 */
export const injectTabsLabels = tabsLabels.inject;
