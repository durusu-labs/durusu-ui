import { NgModule } from '@angular/core';
import { RadialSlider } from './radial-slider';
import { RadialSliderThumb, RadialSliderThumbIcon } from './radial-slider-slots';

@NgModule({
    imports: [RadialSlider, RadialSliderThumb, RadialSliderThumbIcon],
    exports: [RadialSlider, RadialSliderThumb, RadialSliderThumbIcon]
})
export class RadialSliderModule {}
