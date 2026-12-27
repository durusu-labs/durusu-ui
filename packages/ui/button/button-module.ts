import { NgModule } from '@angular/core';
import { Button } from './button';
import { Fab } from './fab';
import { IconButton } from './icon-button';

@NgModule({
    imports: [Button, IconButton, Fab],
    exports: [Button, IconButton, Fab]
})
export class ButtonModule {}
