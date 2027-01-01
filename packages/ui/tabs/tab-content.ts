import { Directive, inject, TemplateRef } from '@angular/core';
import { DURUSU_TAB } from './tabs-types';

/** Content of a tab, built when the tab is first selected. */
@Directive({
    selector: 'ng-template[tabContent]'
})
export class TabContent {
    /** @docs-private */
    readonly template = inject<TemplateRef<unknown>>(TemplateRef);

    /**
     * Tab that the content belongs to.
     * @docs-private
     */
    readonly _tab = inject(DURUSU_TAB, { optional: true });
}
