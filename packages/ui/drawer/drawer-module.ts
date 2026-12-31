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

/** The drawer, its trigger and the content parts, as one import. */
const DRAWER_PARTS = [
    Drawer,
    DrawerTrigger,
    DrawerHeader,
    DrawerTitle,
    DrawerContent,
    DrawerFooter,
    DrawerActions,
    DrawerClose,
    DrawerInitialFocus
];

/** Module that provides the drawer, its trigger and its content parts. */
@NgModule({ imports: DRAWER_PARTS, exports: DRAWER_PARTS })
export class DrawerModule {}
