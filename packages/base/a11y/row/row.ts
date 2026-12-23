/**
 * Possible values of a row's `current` state: whether it is the item the person is on, 
 * and, as `aria-current` says it, what kind of item that is.
 */
export type RowCurrent = boolean | 'page' | 'step' | 'location' | 'date' | 'time';

/** Values a `current` input accepts from a template: a state, or a boolean attribute's text. */
export type RowCurrentInput = RowCurrent | 'true' | 'false' | '' | null | undefined;

/** The `aria-current` kinds, for `rowCurrentAttribute`. */
const CURRENT_KINDS: Readonly<Record<Exclude<RowCurrent, boolean>, true>> = {
    page: true,
    step: true,
    location: true,
    date: true,
    time: true
};

/**
 * Transforms a `current` input: an `aria-current` kind is kept, 
 * and anything else is read as a boolean attribute, where empty and `'true'` are on.
 */
export function rowCurrentAttribute(value: RowCurrentInput): RowCurrent {
    if (typeof value === 'boolean') return value;
    if (value == null || value === 'false') return false;
    if (value === '' || value === 'true') return true;
    return Object.prototype.hasOwnProperty.call(CURRENT_KINDS, value) ? value : true;
}

/**
 * Gets the `aria-current` value for a current row, or `null` for one that is not.
 * @param current The row's state.
 * @param isLink Whether what carries it is a link, for which plain `true` means the page.
 */
export function ariaCurrent(current: RowCurrent, isLink: boolean): string | null {
    if (current === false) return null;
    if (current === true) return isLink ? 'page' : 'true';
    return current;
}
