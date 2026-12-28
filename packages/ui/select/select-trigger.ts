import { Directive, inject, TemplateRef } from '@angular/core';
import { AnyOption } from '@durusu/ui/option';

/** Context of a `selectTrigger` template. */
export interface SelectTriggerContext {
    /** Value of the select: an array when `multiple`. */
    readonly $implicit: unknown;
    /** Chosen options, in listed order. */
    readonly options: readonly AnyOption[];
    /** Whether nothing is chosen. */
    readonly empty: boolean;
}

/** Template shown in the field in place of the chosen options' names. */
@Directive({ selector: 'ng-template[selectTrigger]' })
export class SelectTrigger {
    /** @docs-private */
    readonly template = inject<TemplateRef<SelectTriggerContext>>(TemplateRef);

    /** Types the template's context. */
    static ngTemplateContextGuard(
        _directive: SelectTrigger,
        _context: unknown
    ): _context is SelectTriggerContext {
        return true;
    }
}
