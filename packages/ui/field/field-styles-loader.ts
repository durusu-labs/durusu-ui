import { Component, ViewEncapsulation } from '@angular/core';

/**
 * Component that loads the field, field group and field set styles.
 * Its selector must be unique, since Angular derives component IDs from selectors and templates, not styles.
 * @docs-private
 */
@Component({
    selector: 'durusu-field-styles-loader',
    template: '',
    styleUrl: './field.scss',
    encapsulation: ViewEncapsulation.None
})
export class _FieldStylesLoader {}
