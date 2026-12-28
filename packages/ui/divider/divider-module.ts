import { NgModule } from '@angular/core';
import { Divider, DividerContent, DividerLabel } from './divider';

/** Module that provides the divider and its slots. */
@NgModule({
    imports: [Divider, DividerContent, DividerLabel],
    exports: [Divider, DividerContent, DividerLabel]
})
export class DividerModule {}
