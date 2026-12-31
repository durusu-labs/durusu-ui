import { defineConfig } from '@durusu/base/config';
import { ShowErrors } from '@durusu/base/forms';
import { Color } from '@durusu/ui/common';
import { OptionFilter } from '@durusu/ui/option';
import { ChipAppearance } from './chips-types';

/** Object that can be used to configure the default options for chips. */
export interface ChipsConfig {
    /** Appearance of chips. */
    appearance: ChipAppearance;

    /** Colour role of chips. */
    color: Color | undefined;

    /** Whether selected chips show a checkmark. */
    showCheckmark: boolean;

    /** `KeyboardEvent.key` values that end a grid entry; single characters also split pastes. */
    separators: readonly string[];

    /** Whether leftover text in a grid's input becomes an entry on blur. */
    addOnBlur: boolean;

    /** When an invalid listbox or grid shows its errors. */
    showErrors: ShowErrors;

    /** How a grid input's suggestions match the typed text. */
    suggestionFilter: OptionFilter;
}

/** Text used by chips, provided separately for localization. */
export interface ChipsLabels {
    /** Returns the accessible name of a chip's remove button. */
    remove: (label: string) => string;

    /** Returns the announcement when a chip is removed. */
    removed: (label: string) => string;

    /** Returns the text of the button that reveals hidden chips. */
    more: (count: number) => string;

    /** Text of the same button once the chips show. */
    less: string;

    /** Returns the accessible name of an edited chip's field. */
    edit: (label: string) => string;

    /** Returns the announcement when a chip moves. */
    moved: (label: string, position: number, total: number) => string;

    /** Returns the announcement when a full grid rejects an entry. */
    limit: (max: number) => string;

    /** Returns the announcement when a faulted entry is added. */
    invalid: (label: string, error: string) => string;

    /** Returns a filter chip's summary of its chosen labels. */
    filterValue: (labels: readonly string[]) => string;

    /** Text of a filter chip's clear button. */
    clear: string;
}

/** Config definition for chips. */
const chipsConfig = defineConfig<ChipsConfig>('ChipsConfig', {
    appearance: 'outlined',
    color: undefined,
    showCheckmark: true,
    separators: ['Enter'],
    addOnBlur: false,
    showErrors: 'touched',
    suggestionFilter: 'contains'
});

/** Label definition for chips. */
const chipsLabels = defineConfig<ChipsLabels>('ChipsLabels', {
    remove: label => `Remove ${label}`,
    removed: label => `${label} removed`,
    more: count => `+${String(count)} more`,
    less: 'Show less',
    edit: label => `Edit ${label}`,
    moved: (label, position, total) => `${label} moved to ${String(position)} of ${String(total)}`,
    limit: max => `No more than ${String(max)}.`,
    invalid: (label, error) => `${label}: ${error}`,
    filterValue: labels =>
        labels.length <= 1
            ? (labels[0] ?? '')
            : `${labels[0] ?? ''} +${String(labels.length - 1)} more`,
    clear: 'Clear'
});

/** Provides the default options for chips. Nested providers merge with their parents. */
export const provideChipsConfig = chipsConfig.provide;

/** Provides the chips' labels. Nested providers merge with their parents. */
export const provideChipsLabels = chipsLabels.provide;

/**
 * Injects the current chips config.
 * @docs-private
 */
export const injectChipsConfig = chipsConfig.inject;

/**
 * Injects the current chips labels.
 * @docs-private
 */
export const injectChipsLabels = chipsLabels.inject;
