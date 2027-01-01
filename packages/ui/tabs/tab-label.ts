import { Directive, inject, TemplateRef } from '@angular/core';
import { DURUSU_TAB } from './tabs-types';

/** Custom label of a tab. Takes precedence over the tab's `label`. */
@Directive({
    selector: 'ng-template[tabLabel]'
})
export class TabLabel {
    /** @docs-private */
    readonly template = inject<TemplateRef<unknown>>(TemplateRef);

    /**
     * Tab that the label belongs to.
     * @docs-private
     */
    readonly _tab = inject(DURUSU_TAB, { optional: true });
}
