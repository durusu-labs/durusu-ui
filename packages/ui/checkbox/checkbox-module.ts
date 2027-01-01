import { NgModule } from '@angular/core';
import { Checkbox } from './checkbox';
import { PseudoCheckbox } from './pseudo-checkbox';

/** Module that provides the checkbox and the pseudo checkbox. */
@NgModule({
    imports: [Checkbox, PseudoCheckbox],
    exports: [Checkbox, PseudoCheckbox]
})
export class CheckboxModule {}
