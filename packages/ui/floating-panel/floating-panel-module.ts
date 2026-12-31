import { NgModule } from '@angular/core';
import { FloatingPanel } from './floating-panel';
import { FloatingPanelContent, FloatingPanelFooter } from './floating-panel-slots';
import { FloatingPanelTrigger } from './floating-panel-trigger';

/** The floating panel, its trigger and its content parts, as one import. */
const FLOATING_PANEL_PARTS = [
    FloatingPanel,
    FloatingPanelTrigger,
    FloatingPanelContent,
    FloatingPanelFooter
];

/** Module that provides the floating panel, its trigger and its content parts. */
@NgModule({ imports: FLOATING_PANEL_PARTS, exports: FLOATING_PANEL_PARTS })
export class FloatingPanelModule {}
