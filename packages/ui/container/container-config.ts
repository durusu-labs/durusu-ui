import { defineConfig } from '@durusu/base/config';
import { Size } from '@durusu/ui/common';
import { ContainerPadding } from './container-types';

/** Object that can be used to configure the default options for the container. */
export interface ContainerConfig {
    /** Maximum content width of containers with no `size`. */
    size: Size;
    /** Whether containers with no `fluid` or size of their own span all their room. */
    fluid: boolean;
    /** Inline padding of outermost containers with no `paddingInline`; nested ones take none. */
    paddingInline: ContainerPadding;
    /** Block padding of containers with no `paddingBlock`. */
    paddingBlock: ContainerPadding;
}

/** Config definition for the container. */
const containerConfig = defineConfig<ContainerConfig>('ContainerConfig', {
    size: 'large',
    fluid: false,
    paddingInline: 'auto',
    paddingBlock: 'none'
});

/** Provides the default options for the container. Nested providers merge with their parents. */
export const provideContainerConfig = containerConfig.provide;

/**
 * Injects the current container config.
 * @docs-private
 */
export const injectContainerConfig = containerConfig.inject;
