import { Directive, inject, TemplateRef } from '@angular/core';
import { DURUSU_MENU } from './menu-types';

/** Content of a menu, rendered lazily at each open with the trigger's `menuData`. */
@Directive({ selector: 'ng-template[menuContent]' })
export class MenuContent {
    /** @docs-private */
    readonly template = inject<TemplateRef<unknown>>(TemplateRef);

    /**
     * The menu it is in: a submenu written in it keeps its own.
     * @docs-private
     */
    readonly _menu = inject(DURUSU_MENU, { optional: true });
}
