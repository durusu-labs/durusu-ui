import { defineConfig, resetInvalidNumbers } from '@durusu/base/config';
import { SidebarCollapsible, SidebarPosition, SidebarVariant } from './sidebar-types';

/** Object that can be used to configure the default options for sidebars. */
export interface SidebarConfig {
    /** Side of the layout a sidebar sits on. Defaults to `'start'`. */
    position: SidebarPosition;

    /** How a sidebar collapses. Defaults to `'icon'`. */
    collapsible: SidebarCollapsible;

    /** Look of a sidebar. Defaults to `'sidebar'`. */
    variant: SidebarVariant;

    /** Whether hover or keyboard focus opens a rail over the page. Defaults to `false`. */
    openOnHover: boolean;

    /** Delay in milliseconds before a hovered rail opens. Defaults to `150`. */
    openDelay: number;

    /** Delay in milliseconds before an opened rail closes. Defaults to `300`. */
    closeDelay: number;

    /** Key that toggles the sidebar with Ctrl or Command, such as `'b'`. Defaults to `null`. */
    shortcut: string | null;

    /** Whether choosing an item closes the drawer the sidebar is in. Defaults to `true`. */
    closeOnNavigation: boolean;

    /** Whether a submenu or group opens when an item inside becomes current. Defaults to `true`. */
    expandCurrent: boolean;

    /** Whether the rail shows each item's label in a tooltip. Defaults to `true`. */
    railTooltips: boolean;
}

/** Default sidebar options. */
const DEFAULTS: SidebarConfig = {
    position: 'start',
    collapsible: 'icon',
    variant: 'sidebar',
    openOnHover: false,
    openDelay: 150,
    closeDelay: 300,
    shortcut: null,
    closeOnNavigation: true,
    expandCurrent: true,
    railTooltips: true
};

/** Config definition for the sidebar. */
const sidebarConfig = defineConfig<SidebarConfig>('SidebarConfig', DEFAULTS, config =>
    resetInvalidNumbers(config, ['openDelay', 'closeDelay'], DEFAULTS, 'durusu-sidebar')
);

/** Provides the default options for sidebars. Nested providers merge with their parents. */
export const provideSidebarConfig = sidebarConfig.provide;

/**
 * Injects the current sidebar config.
 * @docs-private
 */
export const injectSidebarConfig = sidebarConfig.inject;

/** Text used by sidebars, provided separately for localization. */
export interface SidebarLabels {
    /** Accessible name of a sidebar's navigation. Defaults to `'Main'`. */
    navigation: string;

    /** Accessible name of a `sidebarRail`. Defaults to `'Toggle sidebar'`. */
    rail: string;
}

/** Label definition for sidebars. */
const sidebarLabels = defineConfig<SidebarLabels>('SidebarLabels', {
    navigation: 'Main',
    rail: 'Toggle sidebar'
});

/** Provides the sidebar labels. Nested providers merge with their parents. */
export const provideSidebarLabels = sidebarLabels.provide;

/**
 * Injects the current sidebar labels.
 * @docs-private
 */
export const injectSidebarLabels = sidebarLabels.inject;
