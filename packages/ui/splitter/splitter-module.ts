import { NgModule } from '@angular/core';
import { Splitter } from './splitter';
import { SplitterPane } from './splitter-pane';

/** Module that exports the splitter and its pane. */
@NgModule({
    imports: [Splitter, SplitterPane],
    exports: [Splitter, SplitterPane]
})
export class SplitterModule {}
