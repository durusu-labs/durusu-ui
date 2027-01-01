/** Possible grips drawn on a splitter's gutters. */
export type SplitterHandle = 'pill' | 'dots' | 'none';

/** Possible storages for a splitter's sizes. */
export type SplitterStorage = 'local' | 'session';

/** Size of a pane, as a percentage (`25`, `'25'`, `'25%'`) or in pixels (`'240px'`). */
export type SplitterSize = number | `${number}` | `${number}%` | `${number}px`;

/**
 * Parsed form of a pane size.
 * @docs-private
 */
export interface ParsedSplitterSize {
    readonly value: number;
    readonly unit: '%' | 'px';
}

/** Event emitted by the splitter's resize outputs. */
export interface SplitterResize {
    /** Each pane's size, in percent. */
    readonly sizes: readonly number[];
    /** Index of the gutter that moved. */
    readonly gutter: number;
}

const SIZE_PATTERN = /^(\d*\.?\d+)\s*(px|%)?$/;

/**
 * Parses a pane size input. Invalid values become `null`.
 * @docs-private
 */
export function splitterSizeAttribute(
    value: SplitterSize | string | null | undefined
): ParsedSplitterSize | null {
    if (typeof value === 'number') {
        return Number.isFinite(value) && value >= 0 ? { value, unit: '%' } : null;
    }
    if (typeof value !== 'string') return null;
    const match = SIZE_PATTERN.exec(value.trim());
    if (!match) return null;
    return { value: Number(match[1]), unit: match[2] === 'px' ? 'px' : '%' };
}
