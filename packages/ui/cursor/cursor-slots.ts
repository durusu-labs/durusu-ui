import { Directive } from '@angular/core';

/** Second line of a cursor's tag, under the title: what the person is doing or saying. */
@Directive({
    selector: '[cursorMessage]',
    host: { class: 'duc-cursor__message' }
})
export class CursorMessage {}

/** Drawing that replaces a cursor's arrow. Its top left corner is the point the cursor is at. */
@Directive({
    selector: '[cursorPointer]',
    host: {
        class: 'duc-cursor__pointer',
        'aria-hidden': 'true'
    }
})
export class CursorPointer {}
