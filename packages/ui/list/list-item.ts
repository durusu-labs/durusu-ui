import {
    afterNextRender,
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    input,
    isDevMode,
    signal,
    untracked,
    ViewEncapsulation
} from '@angular/core';
import { devWarning } from '@durusu/base/utils';
import { ariaCurrent, rowCurrentAttribute, RowCurrent, RowCurrentInput } from '@durusu/base/a11y';
import { classMap } from '@durusu/ui/common';
import { itemOutsideListWarning, multipleActionsWarning } from './list-errors';
import { List } from './list';

/** Component for a list item on an `<li>`: text with a marker, or a row. */
@Component({
    // An <li>, which has its own semantics.
    // eslint-disable-next-line @angular-eslint/component-selector
    selector: 'li[listItem]',
    exportAs: 'listItem',
    template:
        '<div class="duc-list-item__start"><ng-content select="[listItemStart], durusu-avatar, durusu-icon" /></div>' +
        '<div class="duc-list-item__content"><ng-content /></div>' +
        '<ng-content select="[listItemEnd]" />',
    host: {
        '[class]': '_hostClasses()',
        // With an action, the action carries the state.
        '[attr.aria-current]': '_hasAction() ? null : _ariaCurrent()',
        '[attr.aria-disabled]': '!_hasAction() && disabled() ? "true" : null'
    },
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class ListItem {
    private readonly _ancestor = inject(List, { optional: true });
    private readonly _element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /** Number of row parts registered in the item. */
    private readonly _parts = signal(0);

    /** Number of actions registered in the item. */
    private readonly _actions = signal(0);

    /** Whether the item's action is a link. */
    private readonly _actionIsLink = signal(false);

    /** Whether the item is current, or its `aria-current` kind such as `'page'`. */
    readonly current = input<RowCurrent, RowCurrentInput>(false, {
        transform: rowCurrentAttribute
    });

    /** Whether the item is disabled. Its action can't be focused or followed. */
    readonly disabled = input(false, { transform: booleanAttribute });

    /** Whether the item is laid out as a row. */
    readonly isRow = computed(() => this._parts() > 0);

    /** Whether the item has a link or a button that stands for it. */
    protected readonly _hasAction = computed(() => this._actions() > 0);

    /**
     * Value of `aria-current` for the item or its action.
     * @docs-private
     */
    readonly _ariaCurrent = computed(() => ariaCurrent(this.current(), this._actionIsLink()));

    protected readonly _hostClasses = computed(() => {
        const row = this.isRow();
        return classMap({
            block: 'duc-list-item',
            modifiers: [
                row && 'row',
                ['interactive', this._hasAction() && !this.disabled()],
                ['current', this.current() !== false],
                ['disabled', this.disabled()]
            ]
        });
    });

    constructor() {
        const list = this._ancestor;
        // Read once the item is in the page: a plain list may stand between it and the list.
        const listed = () => !!list && this._element.parentElement === list._element;
        if (list) {
            // The list counts its rows, so `auto` markers are none on a list of rows.
            let unregister: (() => void) | null = null;
            effect(() => {
                const row = this.isRow();
                untracked(() => {
                    if (row && !unregister && listed()) unregister = list._registerRow();
                    if (!row && unregister) {
                        unregister();
                        unregister = null;
                    }
                });
            });
            inject(DestroyRef).onDestroy(() => unregister?.());
        }
        if (isDevMode()) {
            afterNextRender(() => {
                if (!listed()) devWarning(itemOutsideListWarning(), this._element);
            });
            let warned = false;
            effect(() => {
                if (this._actions() > 1 && !warned) {
                    warned = true;
                    untracked(() => devWarning(multipleActionsWarning(), this._element));
                }
            });
        }
    }

    /**
     * Registers a row part, and returns its unregister function.
     * @docs-private
     */
    _registerPart(): () => void {
        this._parts.update(count => count + 1);
        return () => this._parts.update(count => count - 1);
    }

    /**
     * Registers the row's action, and returns its unregister function.
     * @docs-private
     */
    _registerAction(isLink: boolean): () => void {
        this._actions.update(count => count + 1);
        this._actionIsLink.set(isLink);
        return () => this._actions.update(count => count - 1);
    }
}
