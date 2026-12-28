import { NgModule } from '@angular/core';
import { TreeviewIcon, TreeviewLabel } from '@durusu/ui/treeview';
import { Treeselect } from './treeselect';

const TREESELECT_DECLARATIONS = [Treeselect, TreeviewIcon, TreeviewLabel];

@NgModule({
    imports: TREESELECT_DECLARATIONS, 
    exports: TREESELECT_DECLARATIONS 
})
export class TreeselectModule {}
