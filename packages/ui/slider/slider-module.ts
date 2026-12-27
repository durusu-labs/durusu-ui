import { NgModule } from '@angular/core';
import { Slider } from './slider';
import { SliderThumb, SliderThumbIcon } from './slider-slots';

@NgModule({
    imports: [Slider, SliderThumb, SliderThumbIcon],
    exports: [Slider, SliderThumb, SliderThumbIcon]
})
export class SliderModule {}
