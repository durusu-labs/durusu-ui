import { NgModule } from '@angular/core';
import { TreeviewIcon, TreeviewLabel } from '@durusu/ui/treeview';
import { Treeselect } from './treeselect';

@NgModule({
    imports: [Treeselect, TreeviewIcon, TreeviewLabel],
    exports: [Treeselect, TreeviewIcon, TreeviewLabel]
})
export class TreeselectModule {}
