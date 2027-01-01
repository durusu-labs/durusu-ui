import { NgModule } from '@angular/core';
import { Collapsible } from './collapsible';
import { CollapsibleContent, CollapsibleIcon } from './collapsible-slots';
import { CollapsibleTrigger } from './collapsible-trigger';

/** Module that provides the collapsible and its directives. */
@NgModule({
    imports: [Collapsible, CollapsibleTrigger, CollapsibleContent, CollapsibleIcon],
    exports: [Collapsible, CollapsibleTrigger, CollapsibleContent, CollapsibleIcon]
})
export class CollapsibleModule {}
