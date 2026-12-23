import { Component, ViewEncapsulation } from '@angular/core';

/**
 * Loader for the a11y structural styles, which hold `.dub-assistive-only` and 
 * `.dub-focus-forced`.
 * @docs-private
 */
@Component({
    selector: 'durusu-a11y-styles-loader',
    template: '',
    styleUrl: './a11y-structural-styles.scss',
    encapsulation: ViewEncapsulation.None
})
export class _A11yStylesLoader {}
