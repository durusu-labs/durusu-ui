import { defineConfig } from '@durusu/base/config';

/** Object that can be used to configure the default options for breadcrumbs. */
export interface BreadcrumbConfig {
    /** Text separator, such as `'/'`. `null` uses the chevron. */
    separator: string | null;
    /** Number of crumbs above which the middle collapses into a menu. `null` never collapses. */
    maxVisible: number | null;
    /** Number of crumbs kept before the overflow button. */
    itemsBeforeCollapse: number;
    /** Number of crumbs kept after the overflow button. At least 1. */
    itemsAfterCollapse: number;
}

/** Text used by the breadcrumb, for localization. */
export interface BreadcrumbLabels {
    /** Default accessible label of the navigation landmark. */
    navigation: string;
    /** Formats the overflow button's label from the number of hidden crumbs. */
    overflow: (count: number) => string;
    /** Accessible label of the overflow menu. */
    overflowMenu: string;
}

/** Breadcrumb configuration. */
const breadcrumbConfig = defineConfig<BreadcrumbConfig>('BreadcrumbConfig', {
    separator: null,
    maxVisible: 4,
    itemsBeforeCollapse: 1,
    itemsAfterCollapse: 2
});

/** Breadcrumb labels. */
const breadcrumbLabels = defineConfig<BreadcrumbLabels>('BreadcrumbLabels', {
    navigation: 'Breadcrumb',
    overflow: count => `Show ${count} more ${count === 1 ? 'page' : 'pages'}`,
    overflowMenu: 'More pages'
});

/** Provides the default options for breadcrumbs. Nested providers merge with their parents. */
export const provideBreadcrumbConfig = breadcrumbConfig.provide;

/** Provides the text used by breadcrumbs. */
export const provideBreadcrumbLabels = breadcrumbLabels.provide;

/**
 * Injects the current breadcrumb config.
 * @docs-private
 */
export const injectBreadcrumbConfig = breadcrumbConfig.inject;

/**
 * Injects the current breadcrumb labels.
 * @docs-private
 */
export const injectBreadcrumbLabels = breadcrumbLabels.inject;
