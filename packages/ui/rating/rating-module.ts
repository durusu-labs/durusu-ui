import { NgModule } from '@angular/core';
import { Rating, RatingStar } from './rating';

/** Module that provides the rating. */
@NgModule({ 
    imports: [Rating, RatingStar], 
    exports: [Rating, RatingStar] 
})
export class RatingModule {}
