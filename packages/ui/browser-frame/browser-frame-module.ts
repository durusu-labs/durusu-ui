import { NgModule } from '@angular/core';
import { BrowserFrame } from './browser-frame';
import { BrowserFrameActions, BrowserFrameMedia } from './browser-frame-slots';

/** Module that provides the browser frame and its parts. */
@NgModule({
    imports: [BrowserFrame, BrowserFrameMedia, BrowserFrameActions],
    exports: [BrowserFrame, BrowserFrameMedia, BrowserFrameActions]
})
export class BrowserFrameModule {}
