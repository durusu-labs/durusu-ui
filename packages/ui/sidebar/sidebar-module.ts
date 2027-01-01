import { NgModule } from '@angular/core';
import { Sidebar } from './sidebar';
import { SidebarGroup } from './sidebar-group';
import { SidebarItem } from './sidebar-item';
import { SidebarLayout } from './sidebar-layout';
import {
    SidebarFooter,
    SidebarGroupAction,
    SidebarHeader,
    SidebarItemIcon,
    SidebarItemAction,
    SidebarItemMeta,
    SidebarRail,
    SidebarRow,
    SidebarText
} from './sidebar-slots';
import { SidebarSubmenu } from './sidebar-submenu';
import { SidebarTrigger } from './sidebar-trigger';

/** Module that provides the sidebar. */
@NgModule({
    imports: [
        Sidebar,
        SidebarLayout,
        SidebarHeader,
        SidebarFooter,
        SidebarText,
        SidebarItem,
        SidebarItemIcon,
        SidebarItemMeta,
        SidebarRow,
        SidebarItemAction,
        SidebarGroupAction,
        SidebarRail,
        SidebarGroup,
        SidebarSubmenu,
        SidebarTrigger
    ],
    exports: [
        Sidebar,
        SidebarLayout,
        SidebarHeader,
        SidebarFooter,
        SidebarText,
        SidebarItem,
        SidebarItemIcon,
        SidebarItemMeta,
        SidebarRow,
        SidebarItemAction,
        SidebarGroupAction,
        SidebarRail,
        SidebarGroup,
        SidebarSubmenu,
        SidebarTrigger
    ]
})
export class SidebarModule {}
