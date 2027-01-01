import { Directive, inject, TemplateRef } from '@angular/core';

/** Template of a marquee's items, which the marquee repeats to fill its row. */
@Directive({ selector: 'ng-template[marqueeContent]' })
export class MarqueeContent {
    /** @docs-private */
    readonly template = inject<TemplateRef<unknown>>(TemplateRef);
}
