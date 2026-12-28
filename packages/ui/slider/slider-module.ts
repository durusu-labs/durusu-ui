import { NgModule } from '@angular/core';
import { Slider } from './slider';
import { SliderThumb, SliderThumbIcon, SliderTrack } from './slider-slots';

@NgModule({
    imports: [Slider, SliderThumb, SliderThumbIcon, SliderTrack],
    exports: [Slider, SliderThumb, SliderThumbIcon, SliderTrack]
})
export class SliderModule {}
