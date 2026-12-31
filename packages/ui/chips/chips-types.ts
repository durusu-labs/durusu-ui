import { InjectionToken, Signal } from '@angular/core';
import { Color } from '@durusu/ui/common';
import { Chip } from './chip';
import { ChipInput } from './chip-input';

/** Possible appearances of a chip. */
export type ChipAppearance = 'outlined' | 'tonal' | 'filled';

/** Function that compares two chip values. Typed `any` so typed functions are accepted. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ChipCompareFn<T = any> = (first: T, second: T) => boolean;

/** Event emitted when the user selects or deselects a chip in a listbox. */
export interface ChipListboxChange<V = unknown> {
    /** Chip the user pressed. */
    readonly source: Chip;

    /** Whether the chip is now selected. */
    readonly selected: boolean;

    /** Value of the listbox after the change. */
    readonly value: V;
}

/** Possible reasons a chip grid rejects an entry. */
export type ChipRefusal = 'parse' | 'duplicate' | 'limit' | 'disabled';

/** Event emitted for each entry typed, pasted or picked in a chip input. */
export interface ChipInputEnd {
    /** Trimmed text, or the picked suggestion's label. */
    readonly text: string;

    /** Entry made from the text or suggestion; `null` when `parse` rejected it. */
    readonly value: unknown;

    /** Whether the grid added the entry. */
    readonly added: boolean;

    /** Reason the grid rejected the entry, or `null` when it was added. */
    readonly reason: ChipRefusal | null;

    /** Input the entry was typed in. */
    readonly input: ChipInput;
}

/** Errors a chip grid reports to a form for faulted entries. */
export interface ChipEntryErrors {
    readonly chipEntries: readonly { readonly value: unknown; readonly error: string }[];
}

/** Possible types of chip container. */
export type ChipContainerType = 'set' | 'listbox' | 'grid';

/**
 * Container API used by its chips. Read inside `computed`, so hooks read signals only.
 * @docs-private
 */
export interface ChipContainer {
    /** Type of container, which decides the chips' role, look and keys. */
    readonly type: ChipContainerType;

    /** Whether the container disables every chip. */
    readonly disabled: Signal<boolean>;

    /** Default appearance of its chips. */
    readonly appearance: Signal<ChipAppearance | undefined>;

    /** Default colour role of its chips. */
    readonly color: Signal<Color | undefined>;

    /** Returns a chip's role, or `null` for buttons and links. */
    _chipRole(chip: Chip): string | null;

    /** Returns a chip's `tabindex`, or `null` when it takes no focus. */
    _tabIndex(chip: Chip): number | null;

    /** Whether a chip is selected. */
    _isSelected(chip: Chip): boolean;

    /** Whether the container disables a chip, as at a limit. */
    _isChipDisabled(chip: Chip): boolean;

    /** Whether selected chips show a checkmark. */
    _showsCheckmark(): boolean;

    /** Called when the user presses a chip. */
    _chipClicked(chip: Chip): void;

    /** Called for keys the chip didn't handle. */
    _chipKeydown(chip: Chip, event: KeyboardEvent): void;

    /** Called when a chip takes focus. */
    _chipFocused(chip: Chip): void;

    /** Called when a chip is removed, with the key that removed it, or `null` for the button. */
    _chipRemoving(chip: Chip, key: 'Delete' | 'Backspace' | null): void;

    /** Whether a chip's text can be edited when the chip doesn't say. */
    _isEditable?(chip: Chip): boolean;

    /** Called with a chip's edited text; returns whether it was accepted. */
    _chipEdited?(chip: Chip, text: string): boolean;

    /** Returns a chip's entry error, or `null`. */
    _entryError?(chip: Chip): string | null;
}

/** Injection token used to provide a chip's container to its chips. */
export const DURUSU_CHIP_CONTAINER = new InjectionToken<ChipContainer>('DURUSU_CHIP_CONTAINER');

/**
 * Grid API used by its chip input.
 * @docs-private
 */
export interface ChipGridRef {
    readonly disabled: Signal<boolean>;
    readonly required: Signal<boolean>;
    readonly errorState: Signal<boolean>;
    /** IDs of the field's visible hints or errors. */
    readonly _describedBy: Signal<string | null>;
    /** Adds an entry; returns why not, or `null` when added. */
    _add(value: unknown, text: string): ChipRefusal | null;
    /** Handles the input's keys for the suggestions; returns `true` when handled. */
    _suggestionKey(event: KeyboardEvent): boolean;
    /** Called when the typed text changes. */
    _typed(text: string): void;
    /** Called when focus leaves the input. */
    _inputBlurred(): void;
    readonly _suggesting: Signal<boolean>;
    readonly _suggestionsOpen: Signal<boolean>;
    readonly _suggestionsId: string;
    readonly _activeSuggestionId: Signal<string | null>;
    _registerInput(input: ChipInput): void;
    _unregisterInput(input: ChipInput): void;
    _focusLastChip(): boolean;
}

/**
 * Injection token used to provide a chip grid to its input.
 * @docs-private
 */
export const DURUSU_CHIP_GRID = new InjectionToken<ChipGridRef>('DURUSU_CHIP_GRID');

/** Injection token used to provide a chip input to other directives on its element. */
export const DURUSU_CHIP_INPUT = new InjectionToken<ChipInput>('DURUSU_CHIP_INPUT');
