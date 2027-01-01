import {
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChildren,
    ElementRef,
    forwardRef,
    inject,
    input,
    model,
    output,
    signal,
    untracked,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { IdGenerator, isComposingEvent } from '@durusu/base/a11y';
import { ModalRef } from '@durusu/base/modal';
import { optionalBooleanAttribute, valueOr } from '@durusu/base/utils';
import { matches } from '@durusu/ui/option';
import { injectCommandMenuConfig } from './command-menu-config';
import { CommandMenuItem, CommandMenuParent, DURUSU_COMMAND_MENU } from './command-menu-item';
import { CommandMenuFilter } from './command-menu-types';

/** How many items Page Up and Page Down move by. */
const PAGE = 8;

/**
 * Component that finds and runs commands by typing: a search field over a list of commands, which
 * narrows as the text is typed and is driven from the keyboard. It sits in the page, or in a
 * `<durusu-command-menu-dialog>` opened with a shortcut.
 */
@Component({
    selector: 'durusu-command-menu',
    exportAs: 'durusuCommandMenu',
    templateUrl: './command-menu.html',
    styleUrl: './command-menu.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    providers: [{ provide: DURUSU_COMMAND_MENU, useExisting: forwardRef(() => CommandMenu) }],
    host: { class: 'duc-command-menu' }
})
export class CommandMenu implements CommandMenuParent {
    private readonly _config = injectCommandMenuConfig();

    /** The dialog the menu is in, if it is in one. */
    private readonly _modal = inject(ModalRef, { optional: true });

    /** The typed text. Two-way. */
    readonly query = model('');

    /** Text typed. A model has no transform, so null is taken as none here. */
    protected readonly _query = computed((): string => this.query() ?? '');

    /** How items are matched to the typed text. Defaults to the config's. */
    readonly filter = input(this._config.filter, {
        transform: valueOr<CommandMenuFilter>(this._config.filter)
    });

    /** Placeholder of the search field, which also names it. Defaults to the config's. */
    readonly placeholder = input(this._config.placeholder, {
        transform: valueOr<string>(this._config.placeholder)
    });

    /** Accessible name of the search field and of the list, in place of the placeholder. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /** Whether choosing an item closes the dialog the menu is in. Defaults to the config's. */
    readonly closeOnSelect = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { transform: optionalBooleanAttribute }
    );

    /** Emits the item that was chosen, by a press or by Enter, after its own `(click)`. */
    readonly itemSelect = output<CommandMenuItem>();

    /** ID of the list, which the search field controls. */
    protected readonly _listId = inject(IdGenerator).nextId('duc-command-menu-list');

    private readonly _field = viewChild.required<ElementRef<HTMLInputElement>>('field');
    private readonly _items = contentChildren(CommandMenuItem, { descendants: true });

    /** The items the keys can reach: the ones that show and are not disabled. */
    private readonly _reachable = computed(() =>
        this._items().filter(item => item.visible() && !item.disabled())
    );

    /** The item the keys were last moved to. */
    private readonly _moved = signal<CommandMenuItem | null>(null);

    /** The item the keys are on, which Enter chooses: the first one, until the keys move. */
    readonly active = computed<CommandMenuItem | null>(() => {
        const reachable = this._reachable();
        const moved = this._moved();
        return moved && reachable.includes(moved) ? moved : (reachable[0] ?? null);
    });

    /** Whether no item shows for the typed text. */
    readonly empty = computed(() => !this._items().some(item => item.visible()));

    /** Moves focus to the search field. */
    focus(options?: FocusOptions): void {
        this._field().nativeElement.focus(options);
    }

    /** @docs-private */
    _matches(item: CommandMenuItem): boolean {
        const query = this._query();
        const filter = this.filter();
        if (filter === 'none' || query.trim() === '') return true;
        const text = item.getText();
        const keywords = item.keywords();
        if (typeof filter === 'function') return filter(text, query, keywords);
        return (
            matches(filter, item, query, text) ||
            keywords.some(keyword => matches(filter, item, query, keyword))
        );
    }

    /** @docs-private */
    _activate(item: CommandMenuItem): void {
        this._moved.set(item);
    }

    /** @docs-private */
    _chosen(item: CommandMenuItem): void {
        this.itemSelect.emit(item);
        if (this.closeOnSelect() ?? this._config.closeOnSelect) this._modal?.close();
    }

    /**
     * Takes the typed text, and puts the keys back on the first match.
     * @docs-private
     */
    protected _typed(text: string): void {
        this.query.set(text);
        this._moved.set(null);
    }

    /**
     * Moves through the items from the search field, and chooses one.
     * @docs-private
     */
    protected _keydown(event: KeyboardEvent): void {
        // Keys that pick from an input method's own list are not the menu's.
        if (isComposingEvent(event) || event.altKey || event.ctrlKey || event.metaKey) return;
        const reachable = untracked(this._reachable);
        const index = reachable.indexOf(untracked(this.active) as CommandMenuItem);
        const last = reachable.length - 1;
        let target: number;
        switch (event.key) {
            case 'ArrowDown':
                target = index >= last ? 0 : index + 1;
                break;
            case 'ArrowUp':
                target = index <= 0 ? last : index - 1;
                break;
            case 'PageDown':
                target = Math.min(last, index + PAGE);
                break;
            case 'PageUp':
                target = Math.max(0, index - PAGE);
                break;
            case 'Home':
                target = 0;
                break;
            case 'End':
                target = last;
                break;
            case 'Enter':
                event.preventDefault();
                // Held, as from the press that opened the menu, it runs nothing.
                if (!event.repeat) reachable[index]?.element.click();
                return;
            default:
                return;
        }
        event.preventDefault();
        const item = reachable[target];
        if (!item) return;
        this._moved.set(item);
        item.element.scrollIntoView?.({ block: 'nearest' });
    }
}
