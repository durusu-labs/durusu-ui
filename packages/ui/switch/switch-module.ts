import { NgModule } from '@angular/core';
import { Switch } from './switch';
import { SwitchThumbIcon, SwitchTrackIcon } from './switch-icons';

const SWITCH_DIRECTIVES = [Switch, SwitchThumbIcon, SwitchTrackIcon];

/** Module that provides the switch. */
@NgModule({ imports: SWITCH_DIRECTIVES, exports: SWITCH_DIRECTIVES })
export class SwitchModule {}
