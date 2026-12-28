import { NgModule } from '@angular/core';
import { Treeview } from './treeview';
import { TreeviewIcon, TreeviewLabel } from './treeview-slots';

const TREEVIEW_DECLARATIONS = [Treeview, TreeviewIcon, TreeviewLabel];

@NgModule({ 
    imports: TREEVIEW_DECLARATIONS, 
    exports: TREEVIEW_DECLARATIONS 
})
export class TreeviewModule {}
