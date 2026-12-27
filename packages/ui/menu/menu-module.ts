import { NgModule } from '@angular/core';
import { Menu } from './menu';
import { MenuContent } from './menu-content';
import { MenuGroup, MenuItem, MenuSeparator } from './menu-item';
import { MenuTrigger } from './menu-trigger';

const MENU_DIRECTIVES = [Menu, MenuContent, MenuItem, MenuSeparator, MenuGroup, MenuTrigger];

@NgModule({ imports: MENU_DIRECTIVES, exports: MENU_DIRECTIVES })
export class MenuModule {}
