import { NgModule } from '@angular/core';
import { Avatar } from './avatar';
import { AvatarInitialsPipe } from './avatar-initials';

/** Module that exports the avatar and its initials pipe. */
@NgModule({ 
    imports: [Avatar, AvatarInitialsPipe], 
    exports: [Avatar, AvatarInitialsPipe] 
})
export class AvatarModule {}
