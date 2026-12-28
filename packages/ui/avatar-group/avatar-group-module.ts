import { NgModule } from '@angular/core';
import { AvatarGroup, AvatarGroupOverflow } from './avatar-group';

/** Module that exports the avatar group and its overflow directive. */
@NgModule({ 
    imports: [AvatarGroup, AvatarGroupOverflow], 
    exports: [AvatarGroup, AvatarGroupOverflow] 
})
export class AvatarGroupModule {}
