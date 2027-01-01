/**
 * Warning for a ratio that can't be read.
 * @docs-private
 */
export function unreadableRatioWarning(value: unknown): string {
    return (
        `[durusu-browser-frame] ratio ignored ${JSON.stringify(value)}. It accepts a ratio, such ` +
        "as 1.6, '16 / 10' or '4:3', or 'auto' for a screen as tall as what it shows."
    );
}
