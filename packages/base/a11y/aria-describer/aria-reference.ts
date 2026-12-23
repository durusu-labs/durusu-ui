/** Possible ARIA attributes whose value is a list of ID references. */
export type AriaReferenceAttribute =
    | 'aria-controls'
    | 'aria-describedby'
    | 'aria-details'
    | 'aria-flowto'
    | 'aria-labelledby'
    | 'aria-owns';

/** Gets the IDs an ARIA attribute references, in order. */
export function getAriaReferenceIds(element: Element, attribute: string): string[] {
    return (element.getAttribute(attribute) ?? '').split(/\s+/).filter(Boolean);
}

/** Adds an ID to the references of an ARIA attribute, unless it is already there. */
export function addAriaReferencedId(
    element: Element,
    attribute: AriaReferenceAttribute,
    id: string
): void {
    const currentIds = getAriaReferenceIds(element, attribute);
    const trimmedId = id.trim();
    if (!trimmedId || currentIds.includes(trimmedId)) return;
    element.setAttribute(attribute, [...currentIds, trimmedId].join(' '));
}

/** Removes an ID from the references of an ARIA attribute, and the attribute once it is empty. */
export function removeAriaReferencedId(
    element: Element,
    attribute: AriaReferenceAttribute,
    id: string
): void {
    const trimmedId = id.trim();
    if (!trimmedId) return;
    const currentIds = getAriaReferenceIds(element, attribute);
    const remainingIds = currentIds.filter(existingId => existingId !== trimmedId);
    // We leave the attribute alone when the ID was not in it.
    if (remainingIds.length === currentIds.length) return;
    if (remainingIds.length) element.setAttribute(attribute, remainingIds.join(' '));
    else element.removeAttribute(attribute);
}
