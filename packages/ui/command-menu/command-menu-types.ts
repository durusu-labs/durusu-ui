/**
 * Possible ways of matching items to the typed text, ignoring case and accents:
 * anywhere in an item's text, at the start of one of its words,
 * not at all (the app filters), or by a function.
 */
export type CommandMenuFilter =
    | 'contains'
    | 'startsWith'
    | 'none'
    | ((text: string, query: string, keywords: readonly string[]) => boolean);
