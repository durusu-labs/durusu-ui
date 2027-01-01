import { NgModule } from '@angular/core';
import { OptionModule } from '@durusu/ui/option';
import { NativeSelect } from './native-select';
import { Select } from './select';
import { SelectFooter, SelectHeader } from './select-slots';
import { SelectTrigger } from './select-trigger';

@NgModule({
    imports: [Select, NativeSelect, SelectTrigger, SelectHeader, SelectFooter, OptionModule],
    exports: [Select, NativeSelect, SelectTrigger, SelectHeader, SelectFooter, OptionModule]
})
export class SelectModule {}
