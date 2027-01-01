import { NgModule } from '@angular/core';
import { Tab } from './tab';
import { TabContent } from './tab-content';
import { TabGroup } from './tab-group';
import { TabLabel } from './tab-label';
import { TabLink } from './tab-link';
import { TabNav } from './tab-nav';

const TABS_DECLARATIONS = [TabGroup, Tab, TabLabel, TabContent, TabNav, TabLink];

/** Module that provides the tabs. */
@NgModule({
    imports: TABS_DECLARATIONS,
    exports: TABS_DECLARATIONS
})
export class TabsModule {}
