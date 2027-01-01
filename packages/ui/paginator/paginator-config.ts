import { defineConfig } from '@durusu/base/config';
import { PageRange } from './paginator-types';

/** Object that can be used to configure the default options for paginators. */
export interface PaginatorConfig {
    /** Items per page when a paginator is given none. Defaults to `10`. */
    pageSize: number;

    /** Sizes the page-size select offers. Fewer than two hide it. */
    pageSizeOptions: readonly number[];

    /** Whether the range, "11–20 of 240", is shown. Defaults to `false`. */
    showRange: boolean;

    /** Whether numbered page buttons are shown between the arrows. Defaults to `true`. */
    showPages: boolean;

    /** Whether buttons to the first and last pages are shown. Defaults to `false`. */
    showFirstLast: boolean;

    /** Whether the steps are words rather than chevrons. Defaults to `false`. */
    stepLabels: boolean;

    /** Whether a field to type a page number is shown. Defaults to `false`. */
    showGoTo: boolean;

    /** Number of page buttons on either side of the current one. Defaults to `1`. */
    siblingCount: number;

    /** Number of page buttons always shown at each end. Defaults to `1`. */
    boundaryCount: number;
}

/** Text used by paginators, provided separately for localization. */
export interface PaginatorLabels {
    /** Accessible name of the navigation landmark. Defaults to `'Pagination'`. */
    paginator: string;

    /** Accessible name of the page-size select. Defaults to `'Items per page'`. */
    pageSize: string;

    /** Function that words a size in the select: `'10 per page'`. */
    pageSizeOption: (size: number) => string;

    /** Accessible name of the first-page button. Defaults to `'First page'`. */
    firstPage: string;

    /** Accessible name of the previous-page button. Defaults to `'Previous page'`. */
    previousPage: string;

    /** Accessible name of the next-page button. Defaults to `'Next page'`. */
    nextPage: string;

    /** Accessible name of the last-page button. Defaults to `'Last page'`. */
    lastPage: string;

    /** Word of the first-page button, with `stepLabels`. Defaults to `'First'`. */
    firstStep: string;

    /** Word of the previous-page button, with `stepLabels`. Defaults to `'Previous'`. */
    previousStep: string;

    /** Word of the next-page button, with `stepLabels`. Defaults to `'Next'`. */
    nextStep: string;

    /** Word of the last-page button, with `stepLabels`. Defaults to `'Last'`. */
    lastStep: string;

    /** Words before the page field. Defaults to `'Go to'`. */
    goTo: string;

    /** Function that words what follows the page field. Defaults to `'page'`. */
    goToSuffix: (pageCount: number) => string;

    /** Function that names a page button from its number, counted from 1: `'Page 3'`. */
    page: (page: number) => string;

    /** Function that words the range shown: `'11–20 of 240'`, and `'0 of 0'` with no items. */
    range: (range: PageRange) => string;

    /** Function that words the page announced on a move while the range is hidden. */
    currentPage: (range: PageRange) => string;
}

/** Config definition for paginators. */
const paginatorConfig = defineConfig<PaginatorConfig>('PaginatorConfig', {
    pageSize: 10,
    pageSizeOptions: [10, 25, 50, 100],
    showRange: false,
    showPages: true,
    showFirstLast: false,
    stepLabels: false,
    showGoTo: false,
    siblingCount: 1,
    boundaryCount: 1
});

/** Label definition for paginators. */
const paginatorLabels = defineConfig<PaginatorLabels>('PaginatorLabels', {
    paginator: 'Pagination',
    pageSize: 'Items per page',
    pageSizeOption: size => `${String(size)} per page`,
    firstPage: 'First page',
    previousPage: 'Previous page',
    nextPage: 'Next page',
    lastPage: 'Last page',
    firstStep: 'First',
    previousStep: 'Previous',
    nextStep: 'Next',
    lastStep: 'Last',
    goTo: 'Go to',
    goToSuffix: () => 'page',
    page: page => `Page ${String(page)}`,
    range: ({ first, last, length }) =>
        length === 0 ? '0 of 0' : `${String(first)}–${String(last)} of ${String(length)}`,
    currentPage: ({ page, pageCount }) =>
        pageCount === 0 ? 'No pages' : `Page ${String(page)} of ${String(pageCount)}`
});

/** Provides the default options for paginators. Nested providers merge with their parents. */
export const providePaginatorConfig = paginatorConfig.provide;

/** Provides the paginator labels. Nested providers merge with their parents. */
export const providePaginatorLabels = paginatorLabels.provide;

/**
 * Injects the current paginator config.
 * @docs-private
 */
export const injectPaginatorConfig = paginatorConfig.inject;

/**
 * Injects the current paginator labels.
 * @docs-private
 */
export const injectPaginatorLabels = paginatorLabels.inject;
