import { NgModule } from '@angular/core';
import { ListOption } from './option';
import { OptionGroup } from './option-group';

@NgModule({
    imports: [ListOption, OptionGroup],
    exports: [ListOption, OptionGroup]
})
export class OptionModule {}
