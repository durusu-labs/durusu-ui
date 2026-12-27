import { resetInvalidNumbers, defineConfig } from '@durusu/base/config';
import { MenuAlign, MenuPosition, MenuWidth } from './menu-types';

/** Object that can be used to configure the default options for menus. */
export interface MenuConfig {
    /** Side of the trigger the menu opens on. Defaults to `'bottom'`. */
    position: MenuPosition;

    /** Edge of the trigger the menu lines up with. Defaults to `'start'`. */
    align: MenuAlign;

    /** Whether the menu lies over its trigger instead of beside it. Defaults to `false`. */
    overlapTrigger: boolean;

    /** Width of the menu. Defaults to `'fixed'`, the `width` token. */
    width: MenuWidth;

    /** Least distance in pixels between the menu and the viewport's edge. Defaults to `8`. */
    viewportMargin: number;

    /** Delay in milliseconds before a hover trigger's menu opens. */
    openDelay: number;

    /** Delay in milliseconds before a hover trigger's menu closes after the pointer leaves. */
    closeDelay: number;

    /** Whether focus returns to the trigger when the menu closes. Defaults to `true`. */
    restoreFocus: boolean;

    /** Classes added to every menu's overlay pane, as a theming scope. */
    panelClass: string | readonly string[];
}

/** Default menu options. The gap to the trigger is the `offset` token. */
const MENU_CONFIG_DEFAULTS: MenuConfig = {
    position: 'bottom',
    align: 'start',
    overlapTrigger: false,
    width: 'fixed',
    viewportMargin: 8,
    openDelay: 200,
    closeDelay: 200,
    restoreFocus: true,
    panelClass: []
};

/** Config definition for menus. */
const menuConfig = defineConfig<MenuConfig>('MenuConfig', MENU_CONFIG_DEFAULTS, config =>
    resetInvalidNumbers(
        config,
        ['viewportMargin', 'openDelay', 'closeDelay'],
        MENU_CONFIG_DEFAULTS,
        'durusuMenu'
    )
);

/** Provides the default options for menus. Nested providers merge with their parents. */
export const provideMenuConfig = menuConfig.provide;

/**
 * Injects the current menu config.
 * @docs-private
 */
export const injectMenuConfig = menuConfig.inject;
