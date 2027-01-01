import { NgModule } from '@angular/core';
import { Cursor } from './cursor';
import { CursorMessage, CursorPointer } from './cursor-slots';

/** Module that exports the cursor, its message and its custom pointer. */
@NgModule({
    imports: [Cursor, CursorMessage, CursorPointer],
    exports: [Cursor, CursorMessage, CursorPointer]
})
export class CursorModule {}
