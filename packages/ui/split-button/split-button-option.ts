import {
    afterEveryRender,
    computed,
    Directive,
    inject,
    Injector,
    input,
    signal
} from '@angular/core';
import { DURUSU_MENU_ITEM_CHOICE, MenuItem, MenuItemChoice } from '@durusu/ui/menu';
import { DURUSU_SPLIT_BUTTON } from './split-button-types';

/**
 * Directive that makes a menu item an option of its split button:
 * choosing it makes it the action button's label and the split button's value.
 */
@Directive({
    selector: 'button[menuItem][splitButtonOption]',
    providers: [{ provide: DURUSU_MENU_ITEM_CHOICE, useExisting: SplitButtonOption }],
    host: { '(click)': '_splitButton._choose(this)' }
})
export class SplitButtonOption implements MenuItemChoice {
    protected readonly _splitButton = inject(DURUSU_SPLIT_BUTTON);
    private readonly _injector = inject(Injector);

    /** Value the split button takes when this option is chosen. */
    readonly splitButtonOption = input.required<unknown>();

    /** Whether the option is the split button's action. */
    readonly checked = computed(() => this._splitButton._chosen() === this);

    /** The item's text as last rendered. Empty until the first render is over. */
    private readonly _rendered = signal('');

    /**
     * The option's label, which the action button shows while it is chosen.
     * Read from the item itself on the first render, so the action button is never without a name.
     * @docs-private
     */
    readonly _label = computed(() => this._rendered() || this._item()._label());

    /**
     * Whether the option can't be chosen.
     * @docs-private
     */
    readonly _disabled = computed(() => this._item().disabled());

    constructor() {
        // The label is the item's own text, read once it is rendered and again when it changes.
        afterEveryRender({
            read: () => {
                this._rendered.set(this._item()._label());
            }
        });
    }

    /** The menu item on the same element. It asks for this directive, so it is read late. */
    private _item(): MenuItem {
        return this._injector.get(MenuItem);
    }
}
