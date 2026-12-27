import { NgModule } from '@angular/core';
import { ButtonModule } from '@durusu/ui/button';
import { ButtonGroup } from './button-group';

@NgModule({
    imports: [ButtonGroup, ButtonModule],
    exports: [ButtonGroup, ButtonModule]
})
export class ButtonGroupModule {}
