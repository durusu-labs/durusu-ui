import { Component, ViewEncapsulation } from '@angular/core';

/**
 * Loads the badge styles for both the label and the directive. Needs a unique selector, since
 * Angular derives component IDs from selector and template, not styles.
 * @docs-private
 */
@Component({
    selector: 'durusu-badge-styles-loader',
    template: '',
    styleUrl: './badge.scss',
    encapsulation: ViewEncapsulation.None
})
export class _BadgeStylesLoader {}
