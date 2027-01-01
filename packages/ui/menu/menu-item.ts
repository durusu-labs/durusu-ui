import {
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    input,
    signal,
    ViewEncapsulation
} from '@angular/core';
import { _A11yStylesLoader, FocusOrigin, focusVia, IdGenerator } from '@durusu/base/a11y';
import { StylesRegistry, optionalBooleanAttribute, valueOr } from '@durusu/base/utils';
import { injectRippleMode } from '@durusu/ui/ripple';
import { MenuTriggerBase } from './menu-trigger';
import { DURUSU_MENU, DURUSU_MENU_ITEM_CHOICE } from './menu-types';

/** Possible types of menu item: an action, a setting on or off, or one choice of a set. */
export type MenuItemType = 'action' | 'checkbox' | 'radio';

/** The role each type of item takes. */
const ROLES = {
    action: 'menuitem',
    checkbox: 'menuitemcheckbox',
    radio: 'menuitemradio'
} as const satisfies Record<MenuItemType, string>;

/** Component for an action in a menu, on a native `<button>` or `<a>`. */
@Component({
    // On a native button or link, so activation stays the browser's.
    // eslint-disable-next-line @angular-eslint/component-selector
    selector: 'button[menuItem], a[menuItem]',
    exportAs: 'menuItem',
    template: `
        <!-- Always there, so it stays out of a control-flow block. Empty, it takes no room. -->
        <span class="duc-menu__item-icon"><ng-content select="[menuItemIcon]" /></span>
        <span class="duc-menu__item-label"><ng-content /></span>
        <span class="duc-menu__item-hint"><ng-content select="[menuItemHint]" /></span>
        @if (_checked()) {
            <!-- The check at the end, as on a chosen option. -->
            <svg
                class="duc-menu__item-check"
                viewBox="0 0 24 24"
                aria-hidden="true"
                focusable="false"
            >
                <path d="M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
            </svg>
        }
        @if (_submenu()) {
            <svg
                class="duc-menu__item-submenu-icon"
                viewBox="0 0 24 24"
                aria-hidden="true"
                focusable="false"
            >
                <path d="M8.59 16.59 13.17 12 8.59 7.41 10 6l6 6-6 6z" />
            </svg>
        }
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        class: 'duc-menu__item',
        '[class.duc-menu__item--submenu]': '!!_submenu()',
        '[class.duc-menu__item--disabled]': 'disabled()',
        '[class.duc-menu__item--danger]': 'danger()',
        '[class.duc-menu__item--checked]': '_checked()',
        '[attr.role]': '_role()',
        '[attr.aria-checked]': '_checkable() ? _checked() : null',
        '[attr.type]': '_type',
        tabindex: '-1',
        // The native attribute keeps a button from clicking at all. The ARIA state covers links.
        '[attr.disabled]': '_isButton && disabled() ? "" : null',
        '[attr.aria-disabled]': 'disabled() || null',
        '[attr.data-duc-ripple]': '_rippleMode()',
        '(click)': '_menu?._itemChosen(this)',
        '(mouseenter)': '_menu?._itemHovered(this)',
        '(focus)': '_menu?._itemFocused(this)'
    }
})
export class MenuItem {
    /** The ripple, while the app's ripples are on. */
    protected readonly _rippleMode = injectRippleMode();

    /** The item's element. */
    private readonly _element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /** Whether the item is a `<button>`, which takes the native `disabled` and a `type`. */
    protected readonly _isButton = this._element.tagName === 'BUTTON';

    /** Keeps an item from submitting a form the menu's content is declared in. */
    protected readonly _type = this._isButton ? 'button' : null;

    /**
     * The menu the item belongs to.
     * @docs-private
     */
    readonly _menu = inject(DURUSU_MENU, { optional: true });

    /**
     * The trigger on the item, when it opens a submenu.
     * @docs-private
     */
    readonly _submenu = signal<MenuTriggerBase | null>(null);

    /** Type of item, which sets its role. Defaults to `'action'`. */
    readonly menuItemType = input('action', { transform: valueOr<MenuItemType>('action') });

    /** Whether a `checkbox` or `radio` item is on. Ignored on an action. */
    readonly checked = input(false, { transform: booleanAttribute });

    /** Whether the item is disabled: the arrows skip it, and it can't be chosen. */
    readonly disabled = input(false, { transform: booleanAttribute });

    /** Whether the item destroys something, which it shows in the danger colour. */
    readonly danger = input(false, { transform: booleanAttribute });

    /** Whether choosing the item leaves the menu open. Defaults to `true` for checkbox items. */
    readonly keepOpen = input<boolean | undefined, boolean | string | null | undefined>(undefined, {
        transform: optionalBooleanAttribute
    });

    /** A directive on the item that makes it one choice of a set. */
    private readonly _choice = inject(DURUSU_MENU_ITEM_CHOICE, { optional: true, self: true });

    /** The type in effect: a radio item when a directive keeps its choice. */
    private readonly _itemType = computed(() => (this._choice ? 'radio' : this.menuItemType()));

    /** The item's role, from its type. */
    protected readonly _role = computed(() => ROLES[this._itemType()]);

    /** Whether the item has a checked state, and a check when on. */
    protected readonly _checkable = computed(() => this._itemType() !== 'action');

    /** Whether the item is on. */
    protected readonly _checked = computed(
        () => this._checkable() && (this._choice ? this._choice.checked() : this.checked())
    );

    /**
     * Whether choosing the item leaves the menu open.
     * @docs-private
     */
    readonly _keepOpen = computed(() => this.keepOpen() ?? this._itemType() === 'checkbox');

    /**
     * Focuses the item. The origin decides whether it shows as the keyboard position.
     * @docs-private
     */
    focus(origin: FocusOrigin = 'program'): void {
        focusVia(this._element, origin);
    }

    /**
     * Gets the item's label for type-ahead, without the icon and hint.
     * @docs-private
     */
    _label(): string {
        return this._element.querySelector('.duc-menu__item-label')?.textContent?.trim() ?? '';
    }

    constructor() {
        inject(StylesRegistry).register(_A11yStylesLoader);
        // A disabled link still clicks, so stop it in the capture phase, before other listeners.
        const stopDisabled = (event: Event) => {
            if (!this.disabled()) return;
            event.preventDefault();
            event.stopImmediatePropagation();
        };
        this._element.addEventListener('click', stopDisabled, true);
        inject(DestroyRef).onDestroy(() =>
            this._element.removeEventListener('click', stopDisabled, true)
        );

        // A disabled button hears no keys, so the item that turns disabled under focus hands it
        // to the menu, where the arrows carry on from.
        effect(() => {
            if (this.disabled() && this._element.ownerDocument.activeElement === this._element) {
                this._element.closest<HTMLElement>('.duc-menu__surface')?.focus();
            }
        });
    }
}

/** Component that draws a line between groups of menu items. */
@Component({
    selector: 'durusu-menu-separator',
    template: '',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { class: 'duc-menu__separator', role: 'separator' }
})
export class MenuSeparator {}

/** Component that groups menu items under a heading. Radio items of one choice share a group. */
@Component({
    selector: 'durusu-menu-group',
    template: `
        @if (label()) {
            <span class="duc-menu__group-label" [id]="_labelId">{{ label() }}</span>
        }
        <ng-content />
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        class: 'duc-menu__group',
        role: 'group',
        '[attr.aria-labelledby]': 'label() ? _labelId : null'
    }
})
export class MenuGroup {
    /** The heading shown above the items, which names the group. */
    readonly label = input('', { transform: valueOr('') });

    /** ID of the heading. */
    protected readonly _labelId = inject(IdGenerator).nextId('duc-menu-group-label');
}
