/**
 * Gets a duration as a CSS time, or `null` when there is none. A number, or a string of digits,
 * is in milliseconds. At least 1ms, so that a phase with no duration still has a transition to
 * end it.
 */
export function cssTime(duration: string | number | undefined): string | null {
    if (duration === undefined || duration === '') return null;
    const text = String(duration).trim();
    return `max(1ms, ${/^\d*\.?\d+$/.test(text) ? `${text}ms` : text})`;
}
