import { NgModule } from '@angular/core';
import { Marquee } from './marquee';
import { MarqueeContent } from './marquee-slots';

/** Module that provides the marquee. */
@NgModule({
    imports: [Marquee, MarqueeContent],
    exports: [Marquee, MarqueeContent]
})
export class MarqueeModule {}
