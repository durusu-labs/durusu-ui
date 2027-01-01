import { NgModule } from '@angular/core';
import { Picklist } from './picklist';
import { PicklistItem } from './picklist-item';

/** Module that provides the picklist. */
@NgModule({
    imports: [Picklist, PicklistItem],
    exports: [Picklist, PicklistItem]
})
export class PicklistModule {}
