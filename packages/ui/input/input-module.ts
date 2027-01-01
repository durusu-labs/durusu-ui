import { NgModule } from '@angular/core';
import { TextInput } from './input';
import { InputClear } from './input-clear';
import { InputMask } from './input-mask';
import { InputPasswordToggle } from './input-password-toggle';

@NgModule({
    imports: [TextInput, InputClear, InputMask, InputPasswordToggle],
    exports: [TextInput, InputClear, InputMask, InputPasswordToggle]
})
export class InputModule {}
