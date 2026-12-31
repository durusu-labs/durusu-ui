import { defineConfig } from '@durusu/base/config';
import { Size } from '@durusu/ui/common';

/** Object that can be used to configure the default options for icons. */
export interface IconConfig {
    /** Size of an icon that names none. Defaults to 110% of the surrounding text. */
    size: Size | undefined;
}

/** Config definition for icons. */
const iconConfig = defineConfig<IconConfig>('IconConfig', { size: undefined });

/** Provides the default options for icons. Nested providers merge with their parents. */
export const provideIconConfig = iconConfig.provide;

/**
 * Injects the current icon config.
 * @docs-private
 */
export const injectIconConfig = iconConfig.inject;
