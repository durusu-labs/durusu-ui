import { NgModule } from '@angular/core';
import { FloatingPanel } from './floating-panel';
import { FloatingPanelContent, FloatingPanelFooter } from './floating-panel-slots';
import { FloatingPanelTrigger } from './floating-panel-trigger';

/** Module that provides the floating panel, its trigger and its content parts. */
@NgModule({
    imports: [FloatingPanel, FloatingPanelTrigger, FloatingPanelContent, FloatingPanelFooter],
    exports: [FloatingPanel, FloatingPanelTrigger, FloatingPanelContent, FloatingPanelFooter]
})
export class FloatingPanelModule {}
