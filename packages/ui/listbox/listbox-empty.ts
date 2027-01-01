import { Directive, inject, TemplateRef } from '@angular/core';

/** Template shown in place of the rows when the listbox has none. */
@Directive({ selector: 'ng-template[listboxEmpty]' })
export class ListboxEmpty {
    /** @docs-private */
    readonly template = inject<TemplateRef<unknown>>(TemplateRef);
}
