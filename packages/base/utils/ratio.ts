const NUMBER = /^\d*\.?\d+$/;
const RATIO = /^(\d*\.?\d+)\s*[:/]\s*(\d*\.?\d+)$/;

/**
 * Reads a width to height ratio as a CSS ratio, such as `'4 / 3'`, or `null` when it can't. It
 * takes a number, and text with a colon or a slash: `1.5`, `'4:3'`, `'16 / 9'`.
 */
export function parseRatio(value: number | string): string | null {
    if (typeof value === 'number') {
        return Number.isFinite(value) && value > 0 ? `${value} / 1` : null;
    }
    const text = String(value).trim();
    if (NUMBER.test(text)) return parseFloat(text) > 0 ? `${parseFloat(text)} / 1` : null;
    const ratio = RATIO.exec(text);
    if (!ratio) return null;
    const width = parseFloat(ratio[1] ?? '');
    const height = parseFloat(ratio[2] ?? '');
    return width > 0 && height > 0 ? `${width} / ${height}` : null;
}
