import { Directive, inject, TemplateRef } from '@angular/core';
import { AccordionToggleContext, DURUSU_ACCORDION_ITEM } from './accordion-types';

/** Rich title of an accordion item. */
@Directive({
    selector: '[accordionTitle]',
    host: { class: 'duc-accordion-item__title' }
})
export class AccordionTitle {}

/** Secondary line under an accordion item's title. */
@Directive({
    selector: '[accordionDescription]',
    host: { class: 'duc-accordion-item__description' }
})
export class AccordionDescription {}

/** Decorative icon before an accordion item's title. */
@Directive({
    selector: '[accordionIcon]',
    host: { class: 'duc-accordion-item__icon', 'aria-hidden': 'true' }
})
export class AccordionIcon {}

/** Content at the end of an accordion item's header, such as a count or a badge. */
@Directive({
    selector: '[accordionMeta]',
    host: { class: 'duc-accordion-item__meta' }
})
export class AccordionMeta {}

/** Lazy content of an accordion item, created the first time the item expands. */
@Directive({ selector: 'ng-template[accordionContent]' })
export class AccordionContent {
    /** @docs-private */
    readonly template = inject<TemplateRef<unknown>>(TemplateRef);

    /**
     * Item that the content belongs to.
     * @docs-private
     */
    readonly _item = inject(DURUSU_ACCORDION_ITEM, { optional: true });
}

/** Custom toggle that replaces an accordion item's chevron. */
@Directive({ selector: 'ng-template[accordionToggle]' })
export class AccordionToggle {
    /** @docs-private */
    readonly template = inject<TemplateRef<AccordionToggleContext>>(TemplateRef);

    /** Types the template's context for strict templates. */
    static ngTemplateContextGuard(
        _directive: AccordionToggle,
        _context: unknown
    ): _context is AccordionToggleContext {
        return true;
    }
}
