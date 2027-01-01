import { NgModule } from '@angular/core';
import { Drawer } from './drawer';
import {
    DrawerActions,
    DrawerClose,
    DrawerContent,
    DrawerFooter,
    DrawerHeader,
    DrawerInitialFocus,
    DrawerTitle
} from './drawer-content';
import { DrawerTrigger } from './drawer-trigger';

/** Module that provides the drawer, its trigger and its content parts. */
@NgModule({
    imports: [
        Drawer,
        DrawerTrigger,
        DrawerHeader,
        DrawerTitle,
        DrawerContent,
        DrawerFooter,
        DrawerActions,
        DrawerClose,
        DrawerInitialFocus
    ],
    exports: [
        Drawer,
        DrawerTrigger,
        DrawerHeader,
        DrawerTitle,
        DrawerContent,
        DrawerFooter,
        DrawerActions,
        DrawerClose,
        DrawerInitialFocus
    ]
})
export class DrawerModule {}
