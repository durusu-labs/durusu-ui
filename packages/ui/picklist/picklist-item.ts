import { Directive, inject, input, TemplateRef } from '@angular/core';
import { PicklistItemContext } from './picklist-types';

/**
 * Template that draws each item in either list. Without one, a row is the item's `displayWith` text.
 * Give it `[picklistItemOf]` to type the item under `strictTemplates`.
 */
@Directive({ selector: 'ng-template[picklistItem]' })
export class PicklistItem<T = unknown> {
    /** @docs-private */
    readonly template = inject<TemplateRef<PicklistItemContext<T>>>(TemplateRef);

    /** Items the template's context is typed by. The rows come from `source` and `target`. */
    readonly picklistItemOf = input<readonly T[]>();

    /** Types the template's context. */
    static ngTemplateContextGuard<T>(
        _directive: PicklistItem<T>,
        _context: unknown
    ): _context is PicklistItemContext<T> {
        return true;
    }
}
