import { Directive, inject, TemplateRef } from '@angular/core';

/** Custom separator between crumbs, in place of the chevron. */
@Directive({ selector: 'ng-template[breadcrumbSeparator]' })
export class BreadcrumbSeparator {
    /** @docs-private */
    readonly template = inject<TemplateRef<unknown>>(TemplateRef);
}
