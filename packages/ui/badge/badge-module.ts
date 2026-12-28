import { NgModule } from '@angular/core';
import { BadgeComponent } from './badge';
import { BadgeCountPipe } from './badge-count';
import { BadgeIcon } from './badge-slots';
import { BadgeDirective } from './badge-directive';

/** Badge parts, as a single import. */
const BADGE_PARTS = [BadgeComponent, BadgeIcon, BadgeDirective, BadgeCountPipe];

/** Module that exports the badge, its icon, the `durusuBadge` directive and the count pipe. */
@NgModule({ imports: BADGE_PARTS, exports: BADGE_PARTS })
export class BadgeModule {}
