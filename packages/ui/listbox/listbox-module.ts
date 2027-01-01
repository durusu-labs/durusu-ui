import { NgModule } from '@angular/core';
import { OptionModule } from '@durusu/ui/option';
import { Listbox } from './listbox';
import { ListboxEmpty } from './listbox-empty';
import { ListboxOption } from './listbox-option';

/** Module that provides the listbox, its templates, and the option and option group. */
@NgModule({
    imports: [Listbox, ListboxOption, ListboxEmpty, OptionModule],
    exports: [Listbox, ListboxOption, ListboxEmpty, OptionModule]
})
export class ListboxModule {}
