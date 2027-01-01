import { InjectionToken, Signal } from '@angular/core';
import { MenuBase } from './menu';

/** Possible sides of the trigger a menu opens on. It flips when there is no room. */
export type MenuPosition = 'bottom' | 'top';

/** Possible edges of the trigger a menu lines up with. They mirror under RTL. */
export type MenuAlign = 'start' | 'end';

/** Possible widths of a menu: the `width` token, or the width of its origin. */
export type MenuWidth = 'fixed' | 'origin';

/** Possible reasons a menu closed. `undefined` is a click outside, `close()` or a scroll. */
export type MenuCloseReason = 'click' | 'escape' | 'tab' | 'arrow' | undefined;

/**
 * Injection token that provides the menu an item or a trigger sits in.
 * @docs-private
 */
export const DURUSU_MENU = new InjectionToken<MenuBase>('Menu');

/**
 * One choice of a set that a directive on a menu item keeps for it.
 * @docs-private
 */
export interface MenuItemChoice {
    /** Whether the item is the chosen one. */
    readonly checked: Signal<boolean>;
}

/**
 * Injection token through which a directive on a menu item makes it a radio item
 * and says whether it is the chosen one.
 * @docs-private
 */
export const DURUSU_MENU_ITEM_CHOICE = new InjectionToken<MenuItemChoice>('MenuItemChoice');
