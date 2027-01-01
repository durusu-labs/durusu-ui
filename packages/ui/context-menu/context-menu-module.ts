import { NgModule } from '@angular/core';
import { MenuModule } from '@durusu/ui/menu';
import { ContextMenu } from './context-menu';
import { ContextMenuTrigger } from './context-menu-trigger';

/** Module that provides the context menu, its trigger, and the menu's items and submenus. */
@NgModule({
    imports: [ContextMenu, ContextMenuTrigger, MenuModule],
    exports: [ContextMenu, ContextMenuTrigger, MenuModule]
})
export class ContextMenuModule {}
