import { NgModule } from '@angular/core';
import { Popover, PopoverActions, PopoverClose, PopoverContent, PopoverTitle } from './popover';
import { PopoverTrigger } from './popover-trigger';

/** Module that provides the popover. */
@NgModule({
    imports: [Popover, PopoverTrigger, PopoverContent, PopoverTitle, PopoverActions, PopoverClose],
    exports: [Popover, PopoverTrigger, PopoverContent, PopoverTitle, PopoverActions, PopoverClose]
})
export class PopoverModule {}
