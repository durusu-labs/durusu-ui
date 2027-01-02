import { Directive, inject, TemplateRef } from '@angular/core';

/** Data the icon's template is given. */
export interface CircularMeterGroupIconContext {
    /** The parts' total. */
    readonly $implicit: number;
}

/** Template that draws an icon in the middle of the ring. The total is then written with the label. */
@Directive({ selector: 'ng-template[circularMeterGroupIcon]' })
export class CircularMeterGroupIcon {
    /** @docs-private */
    readonly template = inject<TemplateRef<CircularMeterGroupIconContext>>(TemplateRef);

    /** Types the template's context. */
    static ngTemplateContextGuard(
        _directive: CircularMeterGroupIcon,
        _context: unknown
    ): _context is CircularMeterGroupIconContext {
        return true;
    }
}
