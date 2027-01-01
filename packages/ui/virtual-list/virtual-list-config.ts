import { resetInvalidNumbers, defineConfig } from '@durusu/base/config';
import { Orientation } from '@durusu/ui/common';
import { VirtualListRole } from './virtual-list-types';

/** Object that can be used to configure the default options for the virtual list. */
export interface VirtualListConfig {
    /** Size of every row, in pixels or as `px` or `rem` text. Defaults to `'2.5rem'`. */
    itemSize: number | string;
    /** Orientation of the list. Defaults to `'vertical'`. */
    orientation: Orientation;
    /** Role of the list. Defaults to `'list'`. */
    role: VirtualListRole;
    /** Rows rendered beyond each edge of the view. Defaults to `5`. */
    buffer: number;
    /** Placeholder rows shown while loading. Defaults to `3`. */
    placeholderRows: number;
}

/** Default options for the virtual list. */
const DEFAULTS: VirtualListConfig = {
    itemSize: '2.5rem',
    orientation: 'vertical',
    role: 'list',
    buffer: 5,
    placeholderRows: 3
};

/** Config definition for the virtual list. */
const virtualListConfig = defineConfig<VirtualListConfig>('VirtualListConfig', DEFAULTS, config =>
    resetInvalidNumbers(config, ['buffer', 'placeholderRows'], DEFAULTS, 'durusu-virtual-list')
);

/**
 * Provides the default options for the virtual list. Nested providers merge with their
 * parents.
 */
export const provideVirtualListConfig = virtualListConfig.provide;

/**
 * Injects the current virtual list config.
 * @docs-private
 */
export const injectVirtualListConfig = virtualListConfig.inject;
