import { NgModule } from '@angular/core';
import { CommandMenu } from './command-menu';
import { CommandMenuDialog } from './command-menu-dialog';
import { CommandMenuGroup } from './command-menu-group';
import { CommandMenuItem } from './command-menu-item';
import { CommandMenuEmpty, CommandMenuFooter, CommandMenuShortcut } from './command-menu-slots';

/** The command menu, its dialog and its parts, as one import. */
const COMMAND_MENU_DECLARATIONS = [
    CommandMenu,
    CommandMenuDialog,
    CommandMenuGroup,
    CommandMenuItem,
    CommandMenuShortcut,
    CommandMenuEmpty,
    CommandMenuFooter
];

/** Module that provides the command menu, its dialog and its parts. */
@NgModule({
    imports: COMMAND_MENU_DECLARATIONS,
    exports: COMMAND_MENU_DECLARATIONS
})
export class CommandMenuModule {}
