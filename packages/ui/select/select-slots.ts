import { Directive } from '@angular/core';

/** Content pinned above the list, out of its scroll, such as a heading or a filter. */
@Directive({ selector: '[selectHeader]', host: { class: 'duc-select__header-content' } })
export class SelectHeader {}

/** Content pinned below the list, out of its scroll, such as actions or a count. */
@Directive({ 
    selector: '[selectFooter]', 
    host: { 
        class: 'duc-select__footer-content' 
    } 
})
export class SelectFooter {}
