/**
 * Warning for links to IDs no element on the page has.
 * @docs-private
 */
export function missingSectionsWarning(ids: readonly string[]): string {
    return (
        `[durusu-scrollspy] No element has the id ${ids.map(id => `"${id}"`).join(', ')}. ` +
        'Each scrollspyItem names the id of a section on the page, or links to it with ' +
        'href="#id".'
    );
}

/**
 * Warning for a link that names no section.
 * @docs-private
 */
export function unnamedItemWarning(): string {
    return (
        '[durusu-scrollspy] A scrollspyItem names no section. Give it the id, ' +
        'scrollspyItem="pricing", or link to it, href="#pricing".'
    );
}

/**
 * Warning for a link nested deeper than two levels.
 * @docs-private
 */
export function nestingWarning(id: string): string {
    return (
        `[durusu-scrollspy] The link to "${id}" is nested more than two levels deep. ` +
        'A scrollspy shows two levels at most: link the deeper sections from their parent.'
    );
}

/**
 * Warning for an activation line that can't be measured.
 * @docs-private
 */
export function activationLineWarning(value: unknown): string {
    return (
        `[durusu-scrollspy] activationLine ignored ${JSON.stringify(value)}. It accepts ` +
        "pixels, or a length in px, rem or %, such as '4rem' or '30%'."
    );
}
