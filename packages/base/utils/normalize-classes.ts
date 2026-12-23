/** Splits a class binding into a list of class names. */
export function normalizeClasses(classes: string | readonly string[] | null | undefined): string[] {
    if (!classes) return [];

    const entries = typeof classes === 'string' ? [classes] : classes;

    return entries.flatMap(entry => entry.split(/\s+/)).filter(token => token.length > 0);
}
