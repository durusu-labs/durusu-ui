import { NgModule } from '@angular/core';
import { Chip } from './chip';
import { ChipFilter } from './chip-filter';
import { ChipGrid } from './chip-grid';
import { ChipInput } from './chip-input';
import { ChipListbox } from './chip-listbox';
import { ChipSet } from './chip-set';
import { ChipAvatar, ChipIcon, ChipRemoveIcon } from './chip-slots';

/** Module that provides the chip components and directives. */
@NgModule({
    imports: [
        Chip,
        ChipAvatar,
        ChipIcon,
        ChipRemoveIcon,
        ChipSet,
        ChipListbox,
        ChipGrid,
        ChipInput,
        ChipFilter
    ],
    exports: [
        Chip,
        ChipAvatar,
        ChipIcon,
        ChipRemoveIcon,
        ChipSet,
        ChipListbox,
        ChipGrid,
        ChipInput,
        ChipFilter
    ]
})
export class ChipsModule {}
