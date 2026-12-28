import { oneOfAttribute } from '@durusu/base/utils';

/** Possible appearances of a card. */
export type CardAppearance = 'raised' | 'outlined' | 'filled';

/** Possible values of the `durusuCard` attribute and `appearance`. Empty uses the config. */
export type CardAppearanceAttribute = CardAppearance | '' | null | undefined;

/** Appearances a card takes. */
const APPEARANCES: Readonly<Record<CardAppearance, true>> = {
    raised: true,
    outlined: true,
    filled: true
};

/**
 * Transforms a card's appearance, treating an empty value as unset.
 * @docs-private
 */
export function appearanceAttribute(value: CardAppearanceAttribute): CardAppearance | undefined {
    return oneOfAttribute(APPEARANCES, value, 'appearance');
}

/** Possible alignments of the actions. `stretch` divides the row between them. */
export type CardActionsAlign = 'start' | 'center' | 'end' | 'stretch';

/** Alignments the actions take. */
const ALIGNMENTS: Readonly<Record<CardActionsAlign, true>> = {
    start: true,
    center: true,
    end: true,
    stretch: true
};

/**
 * Transforms the actions' alignment, `start` when unset.
 * @docs-private
 */
export function alignAttribute(value: CardActionsAlign | null | undefined): CardActionsAlign {
    return oneOfAttribute(ALIGNMENTS, value, 'align') ?? 'start';
}
