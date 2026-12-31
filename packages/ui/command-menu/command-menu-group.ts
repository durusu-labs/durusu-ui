import {
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChildren,
    inject,
    input,
    ViewEncapsulation
} from '@angular/core';
import { IdGenerator } from '@durusu/base/a11y';
import { CommandMenuItem } from './command-menu-item';

/** Component that groups commands under a heading. It hides while none of them matches. */
@Component({
    selector: 'durusu-command-menu-group',
    exportAs: 'durusuCommandMenuGroup',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    template: `
        <span class="duc-command-menu__group-label" [id]="_labelId">{{ label() }}</span>
        <ng-content />
    `,
    host: {
        class: 'duc-command-menu__group',
        role: 'group',
        '[attr.aria-labelledby]': '_labelId',
        '[hidden]': '!_visible()'
    }
})
export class CommandMenuGroup {
    /** The heading, which also names the group. */
    readonly label = input.required<string>();

    /** ID of the heading, which names the group. */
    protected readonly _labelId = inject(IdGenerator).nextId('duc-command-menu-group-label');

    /** The group's items. */
    private readonly _items = contentChildren(CommandMenuItem, { descendants: true });

    /** Whether any of the group's items shows. */
    protected readonly _visible = computed(() => this._items().some(item => item.visible()));
}
