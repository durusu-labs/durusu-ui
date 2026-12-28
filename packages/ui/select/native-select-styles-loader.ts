import { Component, ViewEncapsulation } from '@angular/core';

/**
 * Component that loads the native select's styles. Its selector must be unique, 
 * since Angular derives component IDs from selectors and templates, not styles.
 * @docs-private
 */
@Component({
    selector: 'durusu-native-select-styles-loader',
    template: '',
    styleUrl: './native-select.scss',
    encapsulation: ViewEncapsulation.None
})
export class _NativeSelectStylesLoader {}
