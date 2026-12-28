import { NgModule } from '@angular/core';
import { InputGroup } from './input-group';
import { InputGroupAddon } from './input-group-slots';

const INPUT_GROUP_DIRECTIVES = [InputGroup, InputGroupAddon];

/** The input group and its addon, for templates that use both. */
@NgModule({ 
    imports: INPUT_GROUP_DIRECTIVES, 
    exports: INPUT_GROUP_DIRECTIVES 
})
export class InputGroupModule {}
