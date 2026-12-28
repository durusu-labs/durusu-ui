import { NgModule } from '@angular/core';
import { RadialSlider } from './radial-slider';
import { RadialSliderThumb, RadialSliderThumbIcon, RadialSliderTrack } from './radial-slider-slots';

@NgModule({
    imports: [RadialSlider, RadialSliderThumb, RadialSliderThumbIcon, RadialSliderTrack],
    exports: [RadialSlider, RadialSliderThumb, RadialSliderThumbIcon, RadialSliderTrack]
})
export class RadialSliderModule {}
