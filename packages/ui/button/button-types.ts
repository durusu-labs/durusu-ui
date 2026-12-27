/** Possible appearances of a button, by decreasing emphasis. */
export type ButtonAppearance = 'filled' | 'tonal' | 'raised' | 'outlined' | 'text';

/** Possible values of the `durusuButton` and `durusuIconButton` attributes. */
export type ButtonAppearanceAttribute = ButtonAppearance | '' | null | undefined;

/**
 * Transforms an appearance attribute, treating an empty value as unset.
 * @docs-private
 */
export function appearanceAttribute(
    value: ButtonAppearanceAttribute
): ButtonAppearance | undefined {
    return value || undefined;
}
