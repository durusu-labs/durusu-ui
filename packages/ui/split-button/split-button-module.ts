import { NgModule } from '@angular/core';
import { MenuModule } from '@durusu/ui/menu';
import { SplitButton } from './split-button';
import { SplitButtonOption } from './split-button-option';

/** Module that provides the split button, its options and the menu. */
@NgModule({
    imports: [SplitButton, SplitButtonOption, MenuModule],
    exports: [SplitButton, SplitButtonOption, MenuModule]
})
export class SplitButtonModule {}
