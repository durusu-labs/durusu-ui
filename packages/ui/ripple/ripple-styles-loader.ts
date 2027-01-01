import { Component, ViewEncapsulation } from '@angular/core';

/**
 * Component that loads the ripple's styles the first time ripples are on.
 * @docs-private
 */
@Component({
    selector: 'durusu-ripple-styles-loader',
    template: '',
    styleUrl: './ripple.scss',
    encapsulation: ViewEncapsulation.None
})
export class _RippleStylesLoader {}
