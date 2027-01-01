import {
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChildren,
    DestroyRef,
    ElementRef,
    forwardRef,
    inject,
    ViewEncapsulation
} from '@angular/core';
import { _A11yStylesLoader, FocusOrigin, KeyManager } from '@durusu/base/a11y';
import { getDirection } from '@durusu/base/bidi';
import { StylesRegistry } from '@durusu/base/utils';
import { MenuBarRef, MenuTriggerBase } from '@durusu/ui/menu';
import { MenubarItem } from './menubar-item';
import { DURUSU_MENUBAR } from './menubar-types';

/** Component for a bar of menus, such as File, Edit and View, which the arrow keys move along. */
@Component({
    selector: 'durusu-menubar',
    exportAs: 'durusuMenubar',
    template: '<ng-content />',
    styleUrl: './menubar.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    providers: [{ provide: DURUSU_MENUBAR, useExisting: forwardRef(() => Menubar) }],
    host: {
        class: 'duc-menubar',
        role: 'menubar',
        'aria-orientation': 'horizontal',
        '(keydown)': '_onKeydown($event)'
    }
})
export class Menubar implements MenuBarRef {
    private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /** The bar's items, in order. */
    private readonly _items = contentChildren(MenubarItem, { descendants: true });

    private readonly _keys = new KeyManager<MenubarItem>({
        items: this._items,
        orientation: 'horizontal',
        direction: () => getDirection(this._host),
        wrap: true,
        homeAndEnd: true,
        skip: item => item.disabled(),
        label: item => item._label(),
        onActivate: item => item.focus('keyboard')
    });

    /** The item Tab reaches: the last one focused, or else the first that isn't disabled. */
    readonly _tabStop = computed(() => {
        const active = this._keys.activeItem();
        if (active && !active.disabled()) return active;
        return this._items().find(item => !item.disabled()) ?? null;
    });

    constructor() {
        inject(StylesRegistry).register(_A11yStylesLoader);
        inject(DestroyRef).onDestroy(() => this._keys.destroy());
    }

    /** Closes the bar's open menu, if there is one. */
    close(): void {
        this._openItem()?._trigger?.close();
    }

    /**
     * Moves from a menu's trigger to the next or previous item, and into its menu.
     * @docs-private
     */
    _step(trigger: MenuTriggerBase, delta: 1 | -1): void {
        const items = this._items().filter(item => !item.disabled());
        const index = items.findIndex(item => item._trigger === trigger);
        if (index < 0 || items.length < 2) return;
        this._switchTo(items[(index + delta + items.length) % items.length], 'keyboard', true);
    }

    /**
     * Keeps the arrow keys moving from wherever focus went.
     * @docs-private
     */
    _itemFocused(item: MenubarItem): void {
        this._keys.updateActiveItem(item);
    }

    /** Moves along the bar. A menu that was open follows, with focus left on the bar. */
    protected _onKeydown(event: KeyboardEvent): void {
        // Handled already, by the open menu or by the item's trigger.
        if (event.defaultPrevented) return;
        const from = this._keys.activeItem();
        const wasOpen = !!this._openItem();
        if (!this._keys.onKeydown(event)) return;
        const to = this._keys.activeItem();
        if (to && to !== from && wasOpen) this._switchTo(to, 'keyboard', false);
    }

    /** Gets the item whose menu is open, or `null`. */
    private _openItem(): MenubarItem | null {
        return this._items().find(item => item._trigger?.isOpen()) ?? null;
    }

    /**
     * Closes the open menu, focuses `item` and opens its menu, with focus on the menu's first item
     * or left on the bar.
     */
    private _switchTo(item: MenubarItem, origin: FocusOrigin, intoMenu: boolean): void {
        for (const other of this._items()) {
            if (other !== item) other._trigger?.close();
        }
        this._keys.updateActiveItem(item);
        item.focus(origin);
        item._trigger?._openVia(origin, intoMenu ? 'first' : false);
    }
}
