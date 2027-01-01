import { Directive, inject, input, TemplateRef } from '@angular/core';

/** Context of the `virtualListItem` template. */
export interface VirtualListItemContext<T> {
    /** Item of the row. */
    $implicit: T;
    /** Index of the row. */
    index: number;
    /** Number of rows: `total` when given, else the items held. */
    count: number;
    first: boolean;
    last: boolean;
    even: boolean;
    odd: boolean;
}

/** Template for each row of a virtual list. */
@Directive({ selector: 'ng-template[virtualListItem]' })
export class VirtualListItem<T> {
    /** @docs-private */
    readonly template = inject<TemplateRef<VirtualListItemContext<T>>>(TemplateRef);

    /** Items of the list, used only to type the template. */
    readonly virtualListItemOf = input<readonly (T | undefined)[] | null | undefined>();

    /** Types the template context. */
    static ngTemplateContextGuard<T>(
        _directive: VirtualListItem<T>,
        _context: unknown
    ): _context is VirtualListItemContext<T> {
        return true;
    }
}

/** Context of the `virtualListLoadingIndicator` template. */
export interface VirtualListLoadingIndicatorContext {
    /** Index of the row being held. */
    index: number;
}

/** Template for a placeholder row. Defaults to a skeleton line. */
@Directive({ selector: 'ng-template[virtualListLoadingIndicator]' })
export class VirtualListLoadingIndicator {
    /** @docs-private */
    readonly template = inject<TemplateRef<VirtualListLoadingIndicatorContext>>(TemplateRef);

    static ngTemplateContextGuard(
        _directive: VirtualListLoadingIndicator,
        _context: unknown
    ): _context is VirtualListLoadingIndicatorContext {
        return true;
    }
}
