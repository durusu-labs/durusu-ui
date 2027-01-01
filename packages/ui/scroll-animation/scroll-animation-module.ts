import { NgModule } from '@angular/core';
import { ScrollAnimation } from './scroll-animation';
import { ScrollAnimationGroup } from './scroll-animation-group';
import { ScrollParallax } from './scroll-parallax';
import { ScrollProgress } from './scroll-progress';

/** Module that provides the scroll animation. */
@NgModule({
    imports: [ScrollAnimation, ScrollAnimationGroup, ScrollParallax, ScrollProgress],
    exports: [ScrollAnimation, ScrollAnimationGroup, ScrollParallax, ScrollProgress]
})
export class ScrollAnimationModule {}
