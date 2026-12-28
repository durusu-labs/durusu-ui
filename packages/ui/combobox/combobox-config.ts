import { defineConfig } from '@durusu/base/config';
import { ShowErrors } from '@durusu/base/forms';
import { Size } from '@durusu/ui/common';
import { OptionFilter } from '@durusu/ui/option';

/** Object that can be used to configure the default options for the combobox. */
export interface ComboboxConfig {
    /** How options match the typed text. */
    filter: OptionFilter;

    /** Whether a click in the input opens the panel. */
    openOnClick: boolean;

    /** Whether a button in the field clears the choice and the typed text. */
    showClear: boolean;

    /** Time typing must rest before `queryChange` emits, in milliseconds. */
    searchDebounce: number;

    /** When an invalid combobox shows its errors. */
    showErrors: ShowErrors;

    /** Classes added to the overlay pane, for scoped theming. */
    panelClass: string | readonly string[];

    /** Size of the combobox's box, outside a field that sets one. */
    size: Size;
}

/** Text used by the combobox, provided separately for localization. */
export interface ComboboxLabels {
    /** Accessible name of the chevron button. */
    toggle: string;

    /** Accessible name of the clear button. */
    clear: string;

    /** Text shown in the panel and the spinner while `loading`. */
    loading: string;

    /** Returns the line shown when nothing matches. */
    empty: (query: string) => string;

    /** Returns the text of the row that creates a new item. */
    create: (text: string) => string;

    /** Returns the match count, announced as typing rests. */
    results: (count: number) => string;

    /** Accessible name of a multiple combobox's chips. */
    chips: string;
}

/** Config definition for the combobox. */
const comboboxConfig = defineConfig<ComboboxConfig>('ComboboxConfig', {
    filter: 'contains',
    openOnClick: true,
    showClear: false,
    searchDebounce: 250,
    showErrors: 'touched',
    panelClass: [],
    size: 'medium'
});

/** Label definition for the combobox. */
const comboboxLabels = defineConfig<ComboboxLabels>('ComboboxLabels', {
    toggle: 'Show options',
    clear: 'Clear',
    loading: 'Loading…',
    empty: query => `No results for “${query}”`,
    create: text => `Add “${text}”`,
    results: count =>
        count === 0 ? 'No results' : count === 1 ? '1 result' : `${String(count)} results`,
    chips: 'Chosen'
});

/** Provides the default options for the combobox. Nested providers merge with their parents. */
export const provideComboboxConfig = comboboxConfig.provide;

/** Provides the combobox's labels. Nested providers merge with their parents. */
export const provideComboboxLabels = comboboxLabels.provide;

/** 
 * Injects the current combobox config. 
 * @docs-private 
 */
export const injectComboboxConfig = comboboxConfig.inject;

/** 
 * Injects the current combobox labels. 
 * @docs-private 
 */
export const injectComboboxLabels = comboboxLabels.inject;
