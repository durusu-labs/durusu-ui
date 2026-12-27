import { NgModule } from '@angular/core';
import { ToggleButton } from './toggle-button';
import { ToggleGroup } from './toggle-group';

const TOGGLE_BUTTON_DIRECTIVES = [ToggleButton, ToggleGroup];

/** Module that provides the toggle button. */
@NgModule({ imports: TOGGLE_BUTTON_DIRECTIVES, exports: TOGGLE_BUTTON_DIRECTIVES })
export class ToggleButtonModule {}
