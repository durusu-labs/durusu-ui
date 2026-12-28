import { NgModule } from '@angular/core';
import { Combobox } from './combobox';
import { ComboboxOption } from './combobox-option';

@NgModule({
    imports: [Combobox, ComboboxOption],
    exports: [Combobox, ComboboxOption]
})
export class ComboboxModule {}
