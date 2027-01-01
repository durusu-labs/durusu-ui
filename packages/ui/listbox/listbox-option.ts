import { Directive, inject, input, TemplateRef } from '@angular/core';

/** Context of a `listboxOption` template. */
export interface ListboxOptionContext<T = unknown> {
    /** The item. */
    readonly $implicit: T;
    /** Its label, as `optionLabel` reads it. */
    readonly label: string;
    /** Whether the item is chosen. */
    readonly selected: boolean;
    /** Whether the item can't be chosen, as `optionDisabled` reads it. */
    readonly disabled: boolean;
}

/** Template for the content of each row drawn from `options`. `listboxOptionOf` types it. */
@Directive({ selector: 'ng-template[listboxOption]' })
export class ListboxOption<T = unknown> {
    /** @docs-private */
    readonly template = inject<TemplateRef<ListboxOptionContext<T>>>(TemplateRef);

    /** The items, for the template's types only. The rows come from the listbox's `options`. */
    readonly listboxOptionOf = input<readonly T[]>();

    /** Types the template's context for the compiler. */
    static ngTemplateContextGuard<T>(
        _directive: ListboxOption<T>,
        _context: unknown
    ): _context is ListboxOptionContext<T> {
        return true;
    }
}
