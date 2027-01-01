import { NgModule } from '@angular/core';
import { CommandMenu } from './command-menu';
import { CommandMenuDialog } from './command-menu-dialog';
import { CommandMenuGroup } from './command-menu-group';
import { CommandMenuItem } from './command-menu-item';
import { CommandMenuEmpty, CommandMenuFooter, CommandMenuShortcut } from './command-menu-slots';

/** Module that provides the command menu, its dialog and its parts. */
@NgModule({
    imports: [
        CommandMenu,
        CommandMenuDialog,
        CommandMenuGroup,
        CommandMenuItem,
        CommandMenuShortcut,
        CommandMenuEmpty,
        CommandMenuFooter
    ],
    exports: [
        CommandMenu,
        CommandMenuDialog,
        CommandMenuGroup,
        CommandMenuItem,
        CommandMenuShortcut,
        CommandMenuEmpty,
        CommandMenuFooter
    ]
})
export class CommandMenuModule {}
