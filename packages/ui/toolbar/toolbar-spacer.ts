import { Directive } from '@angular/core';

/** Takes the room left in a toolbar, pushing the controls after it to the end. */
@Directive({
    selector: 'durusu-toolbar-spacer, [toolbarSpacer]',
    host: { class: 'duc-toolbar__spacer', 'aria-hidden': 'true' }
})
export class ToolbarSpacer {}
