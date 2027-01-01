import { booleanAttribute, DestroyRef, Directive, ElementRef, inject, input } from '@angular/core';
import { FocusOrigin, focusVia } from '@durusu/base/a11y';
import { MenuTrigger } from '@durusu/ui/menu';
import { DURUSU_MENUBAR } from './menubar-types';

/** Directive for an item of a menubar, on a native `<button>` or `<a>`. */
@Directive({
    selector: 'button[menubarItem], a[menubarItem]',
    exportAs: 'menubarItem',
    host: {
        class: 'duc-menubar__item',
        role: 'menuitem',
        '[class.duc-menubar__item--disabled]': 'disabled()',
        '[attr.type]': '_type',
        // One tab stop for the bar. The arrow keys move between its items.
        '[attr.tabindex]': '_menubar?._tabStop() === this ? 0 : -1',
        // The native attribute keeps a button from clicking at all. The ARIA state covers links.
        '[attr.disabled]': '_isButton && disabled() ? "" : null',
        '[attr.aria-disabled]': 'disabled() || null',
        '(focus)': '_menubar?._itemFocused(this)'
    }
})
export class MenubarItem {
    /** The item's element. */
    private readonly _element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /** Whether the item is a `<button>`, which takes the native `disabled` and a `type`. */
    protected readonly _isButton = this._element.tagName === 'BUTTON';

    /** Keeps an item from submitting a form the bar is in. */
    protected readonly _type = this._isButton ? 'button' : null;

    /** The menubar the item belongs to. */
    protected readonly _menubar = inject(DURUSU_MENUBAR, { optional: true });

    /**
     * The trigger on the item, when it opens a menu.
     * @docs-private
     */
    readonly _trigger = inject(MenuTrigger, { optional: true, self: true });

    /** Whether the item is disabled: the arrows skip it, and it can't be chosen. */
    readonly disabled = input(false, { transform: booleanAttribute });

    constructor() {
        // The item's menu hands the bar the arrow keys that leave it.
        if (this._trigger && this._menubar) this._trigger._bar = this._menubar;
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
    }

    /** Focuses the item. The origin decides whether it shows as the keyboard position. */
    focus(origin: FocusOrigin = 'program'): void {
        focusVia(this._element, origin);
    }

    /**
     * Gets the item's label for type-ahead.
     * @docs-private
     */
    _label(): string {
        return this._element.textContent?.trim() ?? '';
    }
}
