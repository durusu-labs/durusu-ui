import { defineConfig } from '@durusu/base/config';
import { ShowErrors } from '@durusu/base/forms';
import { Size } from '@durusu/ui/common';

/** Object that can be used to configure the default options for the select. */
export interface SelectConfig {
    /** Classes added to every select's overlay pane, for scoped theming. Defaults to none. */
    panelClass: string | readonly string[];

    /** Whether a button in the field clears the choice. Defaults to `false`. */
    showClear: boolean;

    /** When an invalid select shows its errors. Defaults to `'touched'`. */
    showErrors: ShowErrors;

    /** Size of the select's box, outside a field that sets one. Defaults to `'medium'`. */
    size: Size;
}

/** Text used by the select, provided separately for localization. */
export interface SelectLabels {
    /** Accessible name of the clear button. Defaults to `'Clear selection'`. */
    clear: string;

    /** Status text while `loading`, also the spinner's name. Defaults to `'Loading…'`. */
    loading: string;

    /** Status text with no options. Defaults to `'No options'`. */
    empty: string;

    /** Label of the box that chooses every option. Defaults to `'Select all'`. */
    selectAll: string;

    /** Function that words the count after the names that fit. Defaults to `+${count} more`. */
    more: (count: number) => string;
}

/** Config definition for the select. */
const selectConfig = defineConfig<SelectConfig>('SelectConfig', {
    panelClass: [],
    showClear: false,
    showErrors: 'touched',
    size: 'medium'
});

/** Label definition for the select. */
const selectLabels = defineConfig<SelectLabels>('SelectLabels', {
    clear: 'Clear selection',
    loading: 'Loading…',
    empty: 'No options',
    selectAll: 'Select all',
    more: count => `+${String(count)} more`
});

/** Provides the default options for the select. Nested providers merge with their parents. */
export const provideSelectConfig = selectConfig.provide;

/** Provides the select labels. Nested providers merge with their parents. */
export const provideSelectLabels = selectLabels.provide;

/** 
 * Injects the current select config. 
 * @docs-private 
 */
export const injectSelectConfig = selectConfig.inject;

/** 
 * Injects the current select labels. 
 * @docs-private 
 */
export const injectSelectLabels = selectLabels.inject;
