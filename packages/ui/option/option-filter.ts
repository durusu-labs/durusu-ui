// Reading items and matching them to typed text, shared by every list drawn from data.

import { fold } from '@durusu/base/utils';

/** How an item gives one of its parts: a key, or a function. `any`, so typed functions fit. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type OptionAccessor<R> = string | ((item: any) => R);

/** Possible ways of matching items to typed text, ignoring case and accents. */
export type OptionFilter =
    | 'contains'
    | 'startsWith'
    | 'none'
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    | ((item: any, query: string, label: string) => boolean);

/** Reads a property of an item by its accessor, or returns `fallback`. */
export function readItemProperty<R>(
    item: unknown,
    accessor: OptionAccessor<R> | null,
    fallback: R
): R {
    if (accessor === null) return fallback;
    if (typeof accessor === 'function') return accessor(item);
    if (item !== null && typeof item === 'object' && accessor in item) {
        return (item as Record<string, R>)[accessor] ?? fallback;
    }
    return fallback;
}

/** Reads an item's label by its accessor, or returns the item as text. */
export function labelOf(item: unknown, accessor: OptionAccessor<string> | null): string {
    const fallback = item === null || item === undefined ? '' : String(item);
    return String(readItemProperty(item, accessor, fallback) ?? '');
}

/**
 * Finds a folded query in a folded label: anywhere, or at a word's start.
 * @returns Index of the first match, or `-1`.
 */
function findMatch(folded: string, wanted: string, filter: 'contains' | 'startsWith'): number {
    let at = folded.indexOf(wanted);
    if (filter === 'contains') return at;
    // A word starts the label or follows white space. The query may hold spaces too.
    while (at > 0 && !/\s/.test(folded.charAt(at - 1))) at = folded.indexOf(wanted, at + 1);
    return at;
}

/** Whether an item shows for the query, by the filter. */
export function matches(
    filter: OptionFilter,
    item: unknown,
    query: string,
    label: string
): boolean {
    const wanted = fold(query.trim());
    if (wanted === '' || filter === 'none') return true;
    if (typeof filter === 'function') return filter(item, query, label);
    return findMatch(fold(label), wanted, filter) >= 0;
}

/** A run of a label, marked when it is the query's match, for a row to draw. */
export interface LabelSegment {
    /** Text of the run. */
    readonly text: string;

    /** Whether the run is the query's match. */
    readonly match: boolean;
}

/** Cuts a label into runs, with the query's first match marked. */
export function segments(label: string, query: string, filter: OptionFilter): LabelSegment[] {
    const wanted = fold(query.trim());
    if (wanted === '' || filter === 'none' || typeof filter === 'function') {
        return [{ text: label, match: false }];
    }
    // Composed, as `fold()` reads it, so the match's place holds in the text that is cut.
    const text = label.normalize('NFC');
    const at = findMatch(fold(text), wanted, filter);
    if (at < 0) return [{ text: label, match: false }];
    const end = at + wanted.length;
    return [
        { text: text.slice(0, at), match: false },
        { text: text.slice(at, end), match: true },
        { text: text.slice(end), match: false }
    ].filter(segment => segment.text !== '');
}

/** An item as a list draws it: its value, its label, and whether it can be chosen. */
export interface OptionRow {
    /** Index of the item among the items, for `track`. */
    readonly key: number;

    /** The item itself. */
    readonly item: unknown;

    /** What choosing the row chooses. */
    readonly value: unknown;

    /** Text of the row. */
    readonly label: string;

    /** Whether the row is disabled. */
    readonly disabled: boolean;
}

/** Rows under one heading. */
export interface OptionRowGroup {
    /** The heading as a key, for `track`. `''` for rows with no heading. */
    readonly key: string;

    /** The heading, or `null` for rows with none. */
    readonly label: string | null;

    /** The rows under the heading, in the items' order. */
    readonly rows: readonly OptionRow[];
}

/** Turns items into rows, by the list's `optionLabel`, `optionValue` and `optionDisabled`. */
export function toOptionRows(
    items: readonly unknown[],
    label: OptionAccessor<string> | null,
    value: OptionAccessor<unknown> | null,
    disabled: OptionAccessor<boolean> | null
): OptionRow[] {
    return items.map((item, key) => ({
        key,
        item,
        value: readItemProperty(item, value, item),
        label: labelOf(item, label),
        disabled: Boolean(readItemProperty(item, disabled, false))
    }));
}

/** Groups rows under their headings, by `groupBy`, in the order headings first come. */
export function groupOptionRows(
    rows: readonly OptionRow[],
    groupBy: OptionAccessor<string> | null
): OptionRowGroup[] {
    if (groupBy === null) return [{ key: '', label: null, rows }];
    const groups = new Map<string, OptionRow[]>();
    for (const row of rows) {
        const heading = String(readItemProperty(row.item, groupBy, '') ?? '');
        const list = groups.get(heading);
        if (list) list.push(row);
        else groups.set(heading, [row]);
    }
    return [...groups].map(([label, list]) => ({
        key: label,
        label: label || null,
        rows: list
    }));
}
