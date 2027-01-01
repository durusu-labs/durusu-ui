import { NgModule } from '@angular/core';
import { InputGroup } from './input-group';
import { InputGroupAddon } from './input-group-slots';

/** The input group and its addon, for templates that use both. */
@NgModule({
    imports: [InputGroup, InputGroupAddon],
    exports: [InputGroup, InputGroupAddon]
})
export class InputGroupModule {}
