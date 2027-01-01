import { NgModule } from '@angular/core';
import { MenuModule } from '@durusu/ui/menu';
import { Menubar } from './menubar';
import { MenubarItem } from './menubar-item';

/** Module that provides the menubar, its items, and the menus they open. */
@NgModule({
    imports: [Menubar, MenubarItem, MenuModule],
    exports: [Menubar, MenubarItem, MenuModule]
})
export class MenubarModule {}
