import { NgModule } from '@angular/core';
import { Scrollspy } from './scrollspy';
import { ScrollspyItem } from './scrollspy-item';

/** Module that provides the scrollspy. */
@NgModule({
    imports: [Scrollspy, ScrollspyItem],
    exports: [Scrollspy, ScrollspyItem]
})
export class ScrollspyModule {}
