import { defineConfig } from '@durusu/base/config';

/** Object that can be used to configure the default options for autocompletes. */
export interface AutocompleteConfig {
    /** Whether arrowing to a suggestion writes its text into the input. */
    autoSelectActiveOption: boolean;

    /** Whether clicking the input opens the suggestions. */
    openOnClick: boolean;

    /** Delay in milliseconds before `queryChange` emits. */
    searchDebounce: number;

    /** Classes added to every autocomplete's overlay pane. */
    panelClass: string | readonly string[];
}

/** Text used by the autocomplete, for localization. */
export interface AutocompleteLabels {
    /** Accessible label of the loading spinner. */
    loading: string;

    /** Formats the announced number of suggestions. */
    results: (count: number) => string;
}

/** Autocomplete configuration. */
const autocompleteConfig = defineConfig<AutocompleteConfig>('AutocompleteConfig', {
    autoSelectActiveOption: false,
    openOnClick: false,
    searchDebounce: 250,
    panelClass: []
});

/** Autocomplete labels. */
const autocompleteLabels = defineConfig<AutocompleteLabels>('AutocompleteLabels', {
    loading: 'Loading…',
    results: count =>
        count === 0 ? 'No results' : count === 1 ? '1 result' : `${String(count)} results`
});

/** Provides the default options for autocompletes. Nested providers merge with their parents. */
export const provideAutocompleteConfig = autocompleteConfig.provide;

/** Provides the text used by autocompletes. */
export const provideAutocompleteLabels = autocompleteLabels.provide;

/**
 * Injects the current autocomplete config.
 * @docs-private
 */
export const injectAutocompleteConfig = autocompleteConfig.inject;

/**
 * Injects the current autocomplete labels.
 * @docs-private
 */
export const injectAutocompleteLabels = autocompleteLabels.inject;
