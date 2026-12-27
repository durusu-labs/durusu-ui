import { NgModule } from '@angular/core';
import { TextInput } from './input';
import { InputClear } from './input-clear';
import { InputMask } from './input-mask';
import { InputPasswordToggle } from './input-password-toggle';

const INPUT_DIRECTIVES = [TextInput, InputClear, InputMask, InputPasswordToggle];

/** The input, its mask and its buttons, for templates that use them all. */
@NgModule({
    imports: INPUT_DIRECTIVES,
    exports: INPUT_DIRECTIVES
})
export class InputModule {}
