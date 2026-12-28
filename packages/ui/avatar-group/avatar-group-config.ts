import { defineConfig } from '@durusu/base/config';
import { AvatarGroupLayout } from './avatar-group-types';

/** Object that can be used to configure the default options for avatar groups. */
export interface AvatarGroupConfig {
    /** Layout of the avatars. */
    layout: AvatarGroupLayout;

    /** Maximum number of avatars shown before the rest are counted in "+N". At least 1, or `Infinity`. */
    maxVisible: number;

    /** Whether to show "+N" when avatars are hidden. */
    showOverflow: boolean;
}

/** Default maximum number of visible avatars. */
const DEFAULT_MAX = 4;

/**
 * Rounds a number of avatars down to a whole one, at least 1. `Infinity` shows every avatar.
 * @docs-private
 */
export function wholeCount(count: number): number | undefined {
    return Number.isNaN(count) ? undefined : Math.max(1, Math.floor(count));
}

/** Avatar group configuration. */
const avatarGroupConfig = defineConfig<AvatarGroupConfig>(
    'AvatarGroupConfig',
    { layout: 'stack', maxVisible: DEFAULT_MAX, showOverflow: true },
    // Input transforms don't see config values, so validate them here.
    config => ({
        ...config,
        maxVisible: wholeCount(config.maxVisible) ?? DEFAULT_MAX
    })
);

/** Provides the default options for avatar groups. Nested providers merge with their parents. */
export const provideAvatarGroupConfig = avatarGroupConfig.provide;

/**
 * Injects the current avatar group config.
 * @docs-private
 */
export const injectAvatarGroupConfig = avatarGroupConfig.inject;
