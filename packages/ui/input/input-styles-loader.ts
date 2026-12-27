import { Component, ViewEncapsulation } from '@angular/core';

/**
 * Component that loads the input's styles. Its selector must be unique,
 * since Angular derives component IDs from selectors and templates, not styles.
 * @docs-private
 */
@Component({
    selector: 'durusu-input-styles-loader',
    template: '',
    styleUrl: './input.scss',
    encapsulation: ViewEncapsulation.None
})
export class _InputStylesLoader {}
