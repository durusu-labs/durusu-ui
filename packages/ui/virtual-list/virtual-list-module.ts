import { NgModule } from '@angular/core';
import { VirtualList } from './virtual-list';
import { VirtualListItem, VirtualListLoadingIndicator } from './virtual-list-item';

/** Module that provides the virtual list. */
@NgModule({
    imports: [VirtualList, VirtualListItem, VirtualListLoadingIndicator],
    exports: [VirtualList, VirtualListItem, VirtualListLoadingIndicator]
})
export class VirtualListModule {}
