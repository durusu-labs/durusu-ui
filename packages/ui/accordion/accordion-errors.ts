/**
 * Returns the warning for a heading level outside 1 to 6.
 * @docs-private
 */
export function headingLevelWarning(value: unknown, level: number): string {
    return (
        `[durusu-accordion] headingLevel ${String(value)} is not a heading level, so the ` +
        `headers use level ${level}. Give it a whole number from 1 to 6, one below the heading ` +
        'the accordion sits under.'
    );
}
