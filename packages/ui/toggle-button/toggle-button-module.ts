import { NgModule } from '@angular/core';
import { ToggleButton } from './toggle-button';
import { ToggleGroup } from './toggle-group';

/** Module that provides the toggle button. */
@NgModule({
    imports: [ToggleButton, ToggleGroup],
    exports: [ToggleButton, ToggleGroup]
})
export class ToggleButtonModule {}
