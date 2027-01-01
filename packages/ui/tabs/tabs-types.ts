import { InjectionToken, Signal } from '@angular/core';
import { Orientation } from '@durusu/ui/common';
import { Tab } from './tab';
import { TabGroup } from './tab-group';

/** Alignment of the tabs along the bar. */
export type TabsAlign = 'start' | 'center' | 'end' | 'stretch';

/** Whether arrow keys select a tab, or only Enter and Space do. */
export type TabsActivation = 'automatic' | 'manual';

/** Whether panels are built when first selected, or all at once. */
export type TabsRenderMode = 'lazy' | 'eager';

/** Change event emitted when the user selects a tab. */
export interface TabChange {
    readonly index: number;
    readonly value: unknown;
}

/**
 * Group or nav that tab links and the bar read from.
 * @docs-private
 */
export interface TabBar {
    readonly _orientation: Signal<Orientation>;
    /** Whether this is a nav of links rather than a group of tabs. */
    readonly _isNav: boolean;
}

/**
 * Injection token for the tab bar's owner.
 * @docs-private
 */
export const DURUSU_TAB_BAR = new InjectionToken<TabBar>('DURUSU_TAB_BAR');

/**
 * Injection token for the tab group.
 * @docs-private
 */
export const DURUSU_TAB_GROUP = new InjectionToken<TabGroup>('DURUSU_TAB_GROUP');

/**
 * Injection token for the tab.
 * @docs-private
 */
export const DURUSU_TAB = new InjectionToken<Tab>('DURUSU_TAB');
