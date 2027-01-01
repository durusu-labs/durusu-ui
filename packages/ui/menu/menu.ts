import {
    ChangeDetectionStrategy,
    Component,
    Directive,
    computed,
    contentChildren,
    DestroyRef,
    forwardRef,
    inject,
    input,
    output,
    TemplateRef,
    viewChild
} from '@angular/core';
import {
    FocusOrigin,
    hasModifierKey,
    IdGenerator,
    isEscapeDismissal,
    KeyManager
} from '@durusu/base/a11y';
import { optionalBooleanAttribute } from '@durusu/base/utils';
import { MenuContent } from './menu-content';
import { MenuItem } from './menu-item';
import { MenuTriggerBase } from './menu-trigger';
import { MenuAlign, MenuCloseReason, MenuPosition, MenuWidth, DURUSU_MENU } from './menu-types';

/**
 * Base of the menus: the items, their keys and the name, without where the menu opens.
 * @docs-private
 */
@Directive()
export abstract class MenuBase {
    /** Classes added to the overlay pane, after the config's. */
    readonly panelClass = input<string | readonly string[] | undefined>(undefined);

    /** The menu's accessible name. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /** ID of the element that names the menu. An `aria-label` wins over it. */
    readonly ariaLabelledby = input<string | undefined>(undefined, { alias: 'aria-labelledby' });

    /** Emits once the menu has entered. */
    readonly opened = output<void>();

    /** Emits once the menu has left, with the reason. */
    readonly closed = output<MenuCloseReason>();

    /** ID of the menu element, which its open trigger points at. */
    readonly id = inject(IdGenerator).nextId('duc-menu');

    /**
     * The trigger the menu is open from, or `null`.
     * @docs-private
     */
    _trigger: MenuTriggerBase | null = null;

    /**
     * The submenu open from one of the menu's items, or `null`.
     * @docs-private
     */
    _submenu: MenuTriggerBase | null = null;

    /** The content written straight into the menu. */
    private readonly _projected = viewChild.required(TemplateRef);

    // Lazy content. Filtered, so a submenu written in the menu keeps its own.
    private readonly _lazyTemplates = contentChildren(MenuContent, { descendants: true });
    private readonly _lazy = computed(() =>
        this._lazyTemplates().find(content => content._menu === this)
    );

    /**
     * The template the panel renders.
     * @docs-private
     */
    readonly _template = computed(() => this._lazy()?.template ?? this._projected());

    /** Every item in the content, including nested menus' and lazy templates' items. */
    private readonly _allItems = contentChildren(MenuItem, { descendants: true });

    /** The menu's own items, in order. A nested menu's items answer to that menu. */
    private readonly _items = computed(() => this._allItems().filter(item => item._menu === this));

    /** How focus last reached an item, which decides whether it shows as the keyboard position. */
    private _focusOrigin: FocusOrigin = 'program';

    private readonly _keys = new KeyManager<MenuItem>({
        items: this._items,
        wrap: true,
        homeAndEnd: true,
        skip: item => item.disabled(),
        label: item => item._label(),
        onActivate: item => item.focus(this._focusOrigin),
        onTabOut: () => this._trigger?._close('tab')
    });

    constructor() {
        inject(DestroyRef).onDestroy(() => this._keys.destroy());
    }

    /** Whether the menu is open, or on its way in. */
    isOpen(): boolean {
        return this._trigger?.isOpen() ?? false;
    }

    /** Closes the menu, wherever it is open from. */
    close(): void {
        this._trigger?.close();
    }

    /**
     * Moves focus into the rendered menu, or onto its surface when it has no items.
     * @docs-private
     */
    _entered(focus: 'first' | 'last' | false, origin: FocusOrigin, surface: HTMLElement): void {
        this._keys.updateActiveItem(-1);
        if (!focus) return;
        this._focusOrigin = origin;
        if (focus === 'first') this._keys.setFirstItemActive();
        else this._keys.setLastItemActive();
        if (!this._keys.activeItem()) surface.focus();
    }

    /**
     * Handles a keydown that reaches the menu's overlay.
     * @docs-private
     */
    _handleKeydown(event: KeyboardEvent): void {
        // Handled already, by the trigger that opened the menu with this key, or by the consumer.
        if (event.defaultPrevented) return;
        const trigger = this._trigger;
        if (event.repeat && event.key === 'Enter') {
            // Enter held down chooses once. The repeats would choose the items focus moves on to.
            event.preventDefault();
        } else if (isEscapeDismissal(event)) {
            event.preventDefault();
            trigger?._close('escape');
        } else if (trigger?._isSubmenu() && event.key === trigger._submenuKeys().back) {
            event.preventDefault();
            trigger._close('arrow');
        } else if (trigger && this._leaves(event, trigger)) {
            event.preventDefault();
        } else {
            this._focusOrigin = 'keyboard';
            this._keys.onKeydown(event);
        }
    }

    /**
     * Hands a sideways arrow that has no submenu to enter or leave to the bar the menus are open from,
     * which moves to its next menu. Returns whether there is such a bar.
     */
    private _leaves(event: KeyboardEvent, trigger: MenuTriggerBase): boolean {
        const { forward, back } = trigger._submenuKeys();
        if ((event.key !== forward && event.key !== back) || hasModifierKey(event)) return false;
        const root = trigger._root();
        if (!root._bar) return false;
        root._bar._step(root, event.key === forward ? 1 : -1);
        return true;
    }

    /**
     * Swaps the open submenu when the pointer moves to another item.
     * @docs-private
     */
    _itemHovered(item: MenuItem): void {
        const submenu = item._submenu();
        if (this._submenu && this._submenu !== submenu) this._submenu._close(undefined);
        if (submenu && !item.disabled()) submenu._openFromHover();
    }

    /**
     * Keeps the arrow keys moving from wherever focus went.
     * @docs-private
     */
    _itemFocused(item: MenuItem): void {
        this._keys.updateActiveItem(item);
        // A submenu that a hover left open belongs to another item.
        if (this._submenu && this._submenu !== item._submenu()) this._submenu._close(undefined);
    }

    /**
     * Closes the menu when an item is chosen, unless it opens a submenu or stays open.
     * @docs-private
     */
    _itemChosen(item: MenuItem): void {
        if (item.disabled() || item._submenu() || item._keepOpen()) return;
        this._trigger?._close('click');
    }
}

/** Component for a menu of actions, which a trigger opens in an overlay. */
@Component({
    selector: 'durusu-menu',
    exportAs: 'durusuMenu',
    template: '<ng-template><ng-content /></ng-template>',
    changeDetection: ChangeDetectionStrategy.OnPush,
    providers: [{ provide: DURUSU_MENU, useExisting: forwardRef(() => Menu) }],
    host: {
        // The name belongs to the menu in the overlay, not this empty element.
        '[attr.aria-label]': 'null',
        '[attr.aria-labelledby]': 'null'
    }
})
export class Menu extends MenuBase {
    /** Side of the trigger the menu opens on. Defaults to the config's. */
    readonly position = input<MenuPosition | undefined>(undefined);

    /** Edge of the trigger the menu lines up with. Defaults to the config's. */
    readonly align = input<MenuAlign | undefined>(undefined);

    /** Whether the menu lies over its trigger. Defaults to the config's. */
    readonly overlapTrigger = input(undefined, { transform: optionalBooleanAttribute });

    /** Width of the menu. Defaults to the config's. */
    readonly width = input<MenuWidth | undefined>(undefined);
}
