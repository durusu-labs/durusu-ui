import { NgModule } from '@angular/core';
import { OptionModule } from '@durusu/ui/option';
import { NativeSelect } from './native-select';
import { Select } from './select';
import { SelectFooter, SelectHeader } from './select-slots';
import { SelectTrigger } from './select-trigger';

const SELECT_DECLARATIONS = [
    Select,
    NativeSelect,
    SelectTrigger,
    SelectHeader,
    SelectFooter,
    OptionModule
];

@NgModule({
    imports: SELECT_DECLARATIONS,
    exports: SELECT_DECLARATIONS
})
export class SelectModule {}
