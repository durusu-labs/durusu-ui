import {
    booleanAttribute,
    computed,
    Directive,
    ElementRef,
    inject,
    InjectionToken,
    input,
    Signal
} from '@angular/core';
import { IdGenerator } from '@durusu/base/a11y';
import { valueOr } from '@durusu/base/utils';
import { classMap } from '@durusu/ui/common';

/**
 * What an item reads of the command menu it is in.
 * @docs-private
 */
export interface CommandMenuParent {
    /** The item the keys are on, which Enter chooses. */
    readonly active: Signal<CommandMenuItem | null>;
    /** Whether an item shows for the typed text. */
    _matches(item: CommandMenuItem): boolean;
    /** Moves the keys to an item, as the pointer over it does. */
    _activate(item: CommandMenuItem): void;
    /** Reacts to an item being chosen. */
    _chosen(item: CommandMenuItem): void;
}

/**
 * Injection token that provides the command menu to its items.
 * @docs-private
 */
export const DURUSU_COMMAND_MENU = new InjectionToken<CommandMenuParent>('DURUSU_COMMAND_MENU');

/**
 * Directive that makes a button or a link a command: a row of the command menu, shown while it
 * matches the typed text. Its `(click)` runs the command, on a press and on Enter alike.
 */
@Directive({
    selector: 'button[commandMenuItem], a[commandMenuItem]',
    exportAs: 'commandMenuItem',
    host: {
        role: 'option',
        '[id]': 'id',
        '[class]': '_hostClasses()',
        '[hidden]': '!visible()',
        // The search field keeps focus, and names the active row.
        tabindex: '-1',
        '[attr.aria-selected]': 'active()',
        '[attr.aria-disabled]': 'disabled() || null',
        '[attr.disabled]': '_nativeDisabled()',
        '(pointermove)': '_pointerMove()',
        '(click)': '_click()'
    }
})
export class CommandMenuItem {
    private readonly _menu = inject(DURUSU_COMMAND_MENU);

    /** The item's element. */
    readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /** ID of the item, which the search field names while the item is active. */
    readonly id = inject(IdGenerator).nextId('duc-command-menu-item');

    /** Text the item is matched by, in place of the text it shows. */
    readonly value = input<string>();

    /** More words the item is found by, such as synonyms of its command. */
    readonly keywords = input([], { transform: valueOr<readonly string[]>([]) });

    /** Whether the item is disabled: shown, but skipped by the keys and not chosen. */
    readonly disabled = input(false, { transform: booleanAttribute });

    /** Whether the item shows for the typed text. */
    readonly visible = computed(() => this._menu._matches(this));

    /** Whether the keys are on the item, so that Enter chooses it. */
    readonly active = computed(() => this._menu.active() === this);

    /** The host's classes. */
    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-command-menu',
            element: 'item',
            modifiers: [
                ['active', this.active()],
                ['disabled', this.disabled()]
            ]
        })
    );

    /** The native `disabled` attribute, which only a button takes. */
    protected readonly _nativeDisabled = computed(() =>
        this.disabled() && this.element.tagName === 'BUTTON' ? '' : null
    );

    /** Gets the text the item is matched by: its `value`, or what it shows less its shortcut. */
    getText(): string {
        const value = this.value();
        if (value !== undefined) return value;
        let text = '';
        for (const node of Array.from(this.element.childNodes)) {
            const isShortcut =
                node.nodeType === 1 &&
                (node as Element).classList.contains('duc-command-menu__shortcut');
            if (!isShortcut) text += node.textContent ?? '';
        }
        return text.replace(/\s+/g, ' ').trim();
    }

    /** The pointer over an item moves the keys to it, so that both show one active row. */
    protected _pointerMove(): void {
        if (!this.disabled() && !this.active()) this._menu._activate(this);
    }

    /** Tells the menu the item was chosen, by a press or by Enter. */
    protected _click(): void {
        if (!this.disabled()) this._menu._chosen(this);
    }
}
