import { Directive, inject } from '@angular/core';
import { DURUSU_COMMAND_MENU } from './command-menu-item';
import { CommandMenu } from './command-menu';

/** Marks the keys that run an item's command, shown at the row's end. */
@Directive({
    selector: '[commandMenuShortcut]',
    host: { class: 'duc-command-menu__shortcut' }
})
export class CommandMenuShortcut {}

/** What the command menu shows in place of its items when none matches the typed text. */
@Directive({
    selector: '[commandMenuEmpty]',
    host: {
        class: 'duc-command-menu__empty',
        role: 'status',
        '[hidden]': '!_menu.empty()'
    }
})
export class CommandMenuEmpty {
    protected readonly _menu = inject(DURUSU_COMMAND_MENU) as CommandMenu;
}

/** A row pinned below the items, for the keys the menu takes or a link to more. */
@Directive({
    selector: '[commandMenuFooter]',
    host: { class: 'duc-command-menu__footer' }
})
export class CommandMenuFooter {}
