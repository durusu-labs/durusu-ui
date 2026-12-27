import { NgModule } from '@angular/core';
import { RadioButton, RadioGroup } from './radio';

@NgModule({
    imports: [RadioGroup, RadioButton],
    exports: [RadioGroup, RadioButton]
})
export class RadioModule {}
