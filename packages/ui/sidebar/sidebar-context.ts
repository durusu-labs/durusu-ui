import { InjectionToken, Signal } from '@angular/core';
import { SidebarPosition } from './sidebar-types';

/**
 * State a sidebar shares with its parts.
 * @docs-private
 */
export interface SidebarContext {
    /** Whether the sidebar is collapsed to a rail. */
    readonly _rail: Signal<boolean>;
    /** Side the sidebar sits on. */
    readonly _position: Signal<SidebarPosition>;
    /** Whether the rail shows labels in tooltips. */
    readonly _railTooltips: boolean;
    /** Whether a submenu or group opens when an item inside becomes current. */
    readonly _expandCurrent: boolean;
    /** Expands the sidebar. */
    expand(): void;
    /** Toggles the sidebar. */
    toggle(): void;
    /** Called when an item is chosen by a click. */
    _itemChosen(event: Event): void;
}

/**
 * Injection token for the sidebar around a part.
 * @docs-private
 */
export const DURUSU_SIDEBAR = new InjectionToken<SidebarContext>('DURUSU_SIDEBAR');

/**
 * State a submenu shares with its items.
 * @docs-private
 */
export interface SidebarSubmenuContext {
    /** Nesting level of the submenu's items. */
    readonly _childLevel: number;
}

/**
 * Injection token for the submenu around an item.
 * @docs-private
 */
export const DURUSU_SIDEBAR_SUBMENU = new InjectionToken<SidebarSubmenuContext>(
    'DURUSU_SIDEBAR_SUBMENU'
);

/**
 * Part of a sidebar that can be the current page.
 * @docs-private
 */
export interface SidebarActivatable {
    readonly current: Signal<boolean>;
}

/**
 * Injection token for the activatable parts inside a submenu or group.
 * @docs-private
 */
export const DURUSU_SIDEBAR_ACTIVATABLE = new InjectionToken<SidebarActivatable>(
    'DURUSU_SIDEBAR_ACTIVATABLE'
);
