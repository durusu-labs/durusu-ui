import { ChangeDetectionStrategy, Component, forwardRef } from '@angular/core';
import { DURUSU_MENU, MenuBase } from '@durusu/ui/menu';

/** Component for a menu of actions on an area, which opens at the pointer on a right click. */
@Component({
    selector: 'durusu-context-menu',
    exportAs: 'durusuContextMenu',
    template: '<ng-template><ng-content /></ng-template>',
    changeDetection: ChangeDetectionStrategy.OnPush,
    providers: [{ provide: DURUSU_MENU, useExisting: forwardRef(() => ContextMenu) }],
    host: {
        // The name belongs to the menu in the overlay, not this empty element.
        '[attr.aria-label]': 'null',
        '[attr.aria-labelledby]': 'null'
    }
})
export class ContextMenu extends MenuBase {}
