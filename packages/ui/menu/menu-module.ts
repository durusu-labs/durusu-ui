import { NgModule } from '@angular/core';
import { Menu } from './menu';
import { MenuContent } from './menu-content';
import { MenuGroup, MenuItem, MenuSeparator } from './menu-item';
import { MenuTrigger } from './menu-trigger';

@NgModule({
    imports: [Menu, MenuContent, MenuItem, MenuSeparator, MenuGroup, MenuTrigger],
    exports: [Menu, MenuContent, MenuItem, MenuSeparator, MenuGroup, MenuTrigger]
})
export class MenuModule {}
