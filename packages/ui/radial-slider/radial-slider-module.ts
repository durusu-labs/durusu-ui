import { NgModule } from '@angular/core';
import { RadialSlider } from './radial-slider';
import {
    RadialSliderIcon,
    RadialSliderThumb,
    RadialSliderThumbIcon,
    RadialSliderTrack
} from './radial-slider-slots';

@NgModule({
    imports: [
        RadialSlider,
        RadialSliderIcon,
        RadialSliderThumb,
        RadialSliderThumbIcon,
        RadialSliderTrack
    ],
    exports: [
        RadialSlider,
        RadialSliderIcon,
        RadialSliderThumb,
        RadialSliderThumbIcon,
        RadialSliderTrack
    ]
})
export class RadialSliderModule {}
