import { Directive, inject, input, TemplateRef } from '@angular/core';

/** Context of a `comboboxOption` template. */
export interface ComboboxOptionContext<T = unknown> {
    /** Item of the row. */
    readonly $implicit: T;
    /** Label of the item, as `optionLabel` reads it. */
    readonly label: string;
    /** Typed text, for marking the match. */
    readonly query: string;
    /** Whether the item is chosen. */
    readonly selected: boolean;
}

/** Directive for a template that draws each row's content. Pass `[comboboxOptionOf]` for typing. */
@Directive({ selector: 'ng-template[comboboxOption]' })
export class ComboboxOption<T = unknown> {
    /** @docs-private */
    readonly template = inject<TemplateRef<ComboboxOptionContext<T>>>(TemplateRef);

    /** Items, used only to type the template context. */
    readonly comboboxOptionOf = input<readonly T[]>();

    /** Narrows the template context for strict templates. */
    static ngTemplateContextGuard<T>(
        _directive: ComboboxOption<T>,
        _context: unknown
    ): _context is ComboboxOptionContext<T> {
        return true;
    }
}
