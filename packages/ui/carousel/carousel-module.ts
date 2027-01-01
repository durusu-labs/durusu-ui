import { NgModule } from '@angular/core';
import { Carousel } from './carousel';
import { CarouselIndicator, CarouselSlideContent, CarouselStagger } from './carousel-slots';
import { CarouselSlide } from './carousel-slide';

/** Module that provides the carousel and its parts. */
@NgModule({
    imports: [Carousel, CarouselSlide, CarouselSlideContent, CarouselIndicator, CarouselStagger],
    exports: [Carousel, CarouselSlide, CarouselSlideContent, CarouselIndicator, CarouselStagger]
})
export class CarouselModule {}
