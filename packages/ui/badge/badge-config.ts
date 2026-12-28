import { defineConfig } from '@durusu/base/config';
import { ColorWithNeutral } from '@durusu/ui/common';
import { BadgeAppearance, BadgePosition } from './badge-types';

/** Object that can be used to configure the default options for badge labels and directives. */
export interface BadgeConfig {
    /** Appearance of a `<durusu-badge>`. */
    appearance: BadgeAppearance;

    /** Color of a `<durusu-badge>`. */
    color: ColorWithNeutral;

    /** Appearance of a `durusuBadge`. */
    badgeAppearance: BadgeAppearance;

    /** Color of a `durusuBadge`. */
    badgeColor: ColorWithNeutral;

    /** Corner that a `durusuBadge` sits on. */
    badgePosition: BadgePosition;

    /** Largest count a `durusuBadge` shows in full. */
    badgeMax: number;
}

/** Badge configuration. */
const badgeConfig = defineConfig<BadgeConfig>('BadgeConfig', {
    appearance: 'tonal',
    color: 'neutral',
    badgeAppearance: 'filled',
    badgeColor: 'danger',
    badgePosition: 'top end',
    badgeMax: 99
});

/** Provides the default options for badges. Nested providers merge with their parents. */
export const provideBadgeConfig = badgeConfig.provide;

/**
 * Injects the current badge config.
 * @docs-private
 */
export const injectBadgeConfig = badgeConfig.inject;
