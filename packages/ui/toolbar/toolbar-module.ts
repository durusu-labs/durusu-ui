import { NgModule } from '@angular/core';
import { Toolbar } from './toolbar';
import { ToolbarItem, ToolbarTitle } from './toolbar-slots';
import { ToolbarSpacer } from './toolbar-spacer';
import { ToolbarSeparator } from './toolbar-separator';

const TOOLBAR_DECLARATIONS = [Toolbar, ToolbarTitle, ToolbarItem, ToolbarSeparator, ToolbarSpacer];

/** Module that provides the toolbar. */
@NgModule({
    imports: TOOLBAR_DECLARATIONS,
    exports: TOOLBAR_DECLARATIONS
})
export class ToolbarModule {}
