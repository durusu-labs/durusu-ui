import { defineConfig } from '@durusu/base/config';
import { ColorWithNeutral, Size } from '@durusu/ui/common';
import { AvatarShape, AvatarStatusPosition } from './avatar-types';

/** Object that can be used to configure the default options for avatars. */
export interface AvatarConfig {
    /** Color of the avatar. */
    color: ColorWithNeutral;

    /** Size of the avatar, unless a group sets one. */
    size: Size;

    /** Shape of the avatar. */
    shape: AvatarShape;

    /** Corner that the status sits on. */
    statusPosition: AvatarStatusPosition;
}

/** Avatar configuration. */
const avatarConfig = defineConfig<AvatarConfig>('AvatarConfig', {
    color: 'primary',
    size: 'medium',
    shape: 'circle',
    statusPosition: 'bottom end'
});

/** Provides the default options for avatars. Nested providers merge with their parents. */
export const provideAvatarConfig = avatarConfig.provide;

/**
 * Injects the current avatar config.
 * @docs-private
 */
export const injectAvatarConfig = avatarConfig.inject;
