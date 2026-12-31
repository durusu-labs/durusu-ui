import { NgModule } from '@angular/core';
import { Popover, PopoverActions, PopoverClose, PopoverContent, PopoverTitle } from './popover';
import { PopoverTrigger } from './popover-trigger';

/** Parts of the popover. */
const POPOVER_PARTS = [
    Popover,
    PopoverTrigger,
    PopoverContent,
    PopoverTitle,
    PopoverActions,
    PopoverClose
];

/** Module that provides the popover. */
@NgModule({ imports: POPOVER_PARTS, exports: POPOVER_PARTS })
export class PopoverModule {}
