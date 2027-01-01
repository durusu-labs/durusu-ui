import { NgModule } from '@angular/core';
import { Treeview } from './treeview';
import { TreeviewIcon, TreeviewLabel } from './treeview-slots';

@NgModule({
    imports: [Treeview, TreeviewIcon, TreeviewLabel],
    exports: [Treeview, TreeviewIcon, TreeviewLabel]
})
export class TreeviewModule {}
