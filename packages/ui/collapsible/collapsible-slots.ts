import { Directive, ElementRef, inject, isDevMode, TemplateRef } from '@angular/core';
import { devWarning } from '@durusu/base/utils';
import { iconOutsideTriggerWarning } from './collapsible-errors';
import { CollapsibleTrigger } from './collapsible-trigger';
import { DURUSU_COLLAPSIBLE } from './collapsible-types';

/** Directive that marks a collapsible's lazy content, created on first open and then kept. */
@Directive({ selector: 'ng-template[collapsibleContent]' })
export class CollapsibleContent {
    /** @docs-private */
    readonly template = inject<TemplateRef<unknown>>(TemplateRef);

    /**
     * Collapsible that contains the content.
     * @docs-private
     */
    readonly _collapsible = inject(DURUSU_COLLAPSIBLE, { optional: true });
}

/** Directive that marks a decorative icon in a trigger, which turns 180° while open. */
@Directive({
    selector: '[collapsibleIcon]',
    host: { class: 'duc-collapsible-trigger__icon', 'aria-hidden': 'true' }
})
export class CollapsibleIcon {
    constructor() {
        if (isDevMode() && !inject(CollapsibleTrigger, { optional: true })) {
            devWarning(iconOutsideTriggerWarning(), inject(ElementRef).nativeElement);
        }
    }
}
