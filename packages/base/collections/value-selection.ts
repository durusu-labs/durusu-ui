import { computed, Signal } from '@angular/core';

/** Function that says whether two values are the same choice. */
export type CompareFn<T = unknown> = (first: T, second: T) => boolean;

/** Possible results of adding values to a multiple choice. */
export type SelectionAddResult = 'added' | 'limited' | 'unchanged';

/** Possible results of toggling a set of values together. */
export type SelectionToggleAllResult = SelectionAddResult | 'removed';

/** Compares two values by identity, which lets a selection look them up in a set. */
export const sameValue: CompareFn = (first, second) => first === second;

/** Whether a value stands for no choice, which null and undefined do. */
export function isNoneValue(value: unknown): value is null | undefined {
    return value === null || value === undefined;
}

/** Object that can be used to configure a value selection. */
export interface ValueSelectionOptions {
    /** The owner's value, one value or an array of them when multiple. */
    readonly value: Signal<unknown>;
    /** Whether several values may be chosen. */
    readonly multiple: Signal<boolean>;
    /** Function that says whether two values are the same choice. */
    readonly compareWith: Signal<CompareFn>;
    /** Writes the next value back to the owner, called only when the choice changed. */
    readonly commit: (value: unknown) => void;
    /** Values in the order they are listed, which a multiple value keeps to. */
    readonly listed?: Signal<readonly unknown[]>;
    /** Most values a multiple choice may hold. */
    readonly limit?: Signal<number | undefined>;
    /** Whether a value of none counts as chosen while nothing else is, in a single choice. */
    readonly noneShowsChosen?: boolean;
}

/** Selection over a value its owner keeps, read and written through signals. */
export class ValueSelection {
    /** The chosen values as a list, whatever multiple is. */
    readonly values: Signal<readonly unknown[]>;

    /** Whether nothing is chosen. */
    readonly empty: Signal<boolean>;

    /** Whether a multiple choice holds as many values as it may. */
    readonly atLimit: Signal<boolean>;

    /** The chosen values as a set while values compare by identity. */
    private readonly _valueSet: Signal<ReadonlySet<unknown> | null>;

    constructor(private readonly _options: ValueSelectionOptions) {
        this.values = computed(() => {
            const value = _options.value();
            if (_options.multiple()) {
                return Array.isArray(value) ? value.filter(each => !isNoneValue(each)) : [];
            }
            return isNoneValue(value) ? [] : [value];
        });
        this.empty = computed(() => this.values().length === 0);
        this.atLimit = computed(() => {
            const limit = _options.limit?.();
            return _options.multiple() && limit !== undefined && this.values().length >= limit;
        });
        // Every row asks on each change, so identity turns its search into one lookup.
        this._valueSet = computed(() =>
            _options.compareWith() === sameValue ? new Set(this.values()) : null
        );
    }

    /** Whether a value is chosen. */
    has(value: unknown): boolean {
        if (isNoneValue(value)) {
            return !!this._options.noneShowsChosen && !this._options.multiple() && this.empty();
        }
        const set = this._valueSet();
        if (set) return set.has(value);
        const compare = this._options.compareWith();
        return this.values().some(each => compare(value, each));
    }

    /** Takes a value picked on its own and returns whether the choice changed. */
    pick(value: unknown): boolean {
        if (!this._options.multiple()) {
            const current = this.values()[0];
            const next = isNoneValue(value) ? null : value;
            const same =
                next === null
                    ? current === undefined
                    : current !== undefined && this._options.compareWith()(current, next);
            if (same) return false;
            this._options.commit(next);
            return true;
        }
        if (isNoneValue(value)) return this.clear();
        if (this.has(value)) return this.remove([value]);
        return this._add([value]).committed;
    }

    /** Adds values that are not chosen yet, cut to the limit. */
    add(values: readonly unknown[]): SelectionAddResult {
        if (!this._options.multiple()) {
            const first = values.find(value => !isNoneValue(value));
            return first !== undefined && this.pick(first) ? 'added' : 'unchanged';
        }
        return this._add(values).result;
    }

    /** Takes values out of the choice and returns whether any went. */
    remove(values: readonly unknown[]): boolean {
        const compare = this._options.compareWith();
        const current = this.values();
        const kept = current.filter(each => !values.some(value => compare(each, value)));
        if (kept.length === current.length) return false;
        this._options.commit(this._options.multiple() ? kept : null);
        return true;
    }

    /** Chooses all of these values or, when that changes nothing, none of them. */
    toggleAll(values: readonly unknown[]): SelectionToggleAllResult {
        const wanted = values.filter(value => !isNoneValue(value));
        if (wanted.length === 0) return 'unchanged';
        // A single choice holds one value, so it takes the first of them, 
        // or lets go of the one it holds.
        if (!this._options.multiple()) {
            if (wanted.some(value => this.has(value)))
                return this.remove(wanted) ? 'removed' : 'unchanged';
            return this.add(wanted);
        }
        if (wanted.every(value => this.has(value))) {
            return this.remove(wanted) ? 'removed' : 'unchanged';
        }
        const { committed, result } = this._add(wanted);
        if (committed) return result;
        // A limit that leaves no room still lets the values be taken out again.
        return this.remove(wanted) ? 'removed' : 'unchanged';
    }

    /** Clears the choice and returns whether there was one. */
    clear(): boolean {
        if (this.empty()) return false;
        this._options.commit(this._options.multiple() ? [] : null);
        return true;
    }

    /** Whether every one of these values is chosen, which is false for none. */
    allSelected(values: readonly unknown[]): boolean {
        return values.length > 0 && values.every(value => this.has(value));
    }

    /** Whether some but not all of these values are chosen. */
    someSelected(values: readonly unknown[]): boolean {
        let some = false;
        let all = values.length > 0;
        for (const value of values) {
            if (this.has(value)) some = true;
            else all = false;
            if (some && !all) return true;
        }
        return false;
    }

    private _add(values: readonly unknown[]): { committed: boolean; result: SelectionAddResult } {
        const compare = this._options.compareWith();
        const current = this.values();
        const next = [...current];
        for (const value of values) {
            if (!isNoneValue(value) && !next.some(each => compare(each, value))) next.push(value);
        }
        if (next.length === current.length) return { committed: false, result: 'unchanged' };
        const limit = this._options.limit?.();
        if (limit !== undefined && next.length > limit) {
            if (current.length >= limit) return { committed: false, result: 'unchanged' };
            this._options.commit(this._ordered(next.slice(0, limit)));
            return { committed: true, result: 'limited' };
        }
        this._options.commit(this._ordered(next));
        return {
            committed: true,
            result: limit !== undefined && next.length === limit ? 'limited' : 'added'
        };
    }

    /** Puts values in the listed order, with values not listed at the end. */
    private _ordered(values: readonly unknown[]): unknown[] {
        const listed = this._options.listed?.();
        if (!listed || listed.length === 0) return [...values];
        const compare = this._options.compareWith();
        let positionOf: (value: unknown) => number;
        if (compare === sameValue) {
            const positions = new Map<unknown, number>();
            listed.forEach((row, position) => {
                if (!isNoneValue(row) && !positions.has(row)) positions.set(row, position);
            });
            positionOf = value => positions.get(value) ?? Infinity;
        } else {
            positionOf = value => {
                const position = listed.findIndex(row => !isNoneValue(row) && compare(row, value));
                return position < 0 ? Infinity : position;
            };
        }
        return values
            .map((value, order) => ({ value, order, position: positionOf(value) }))
            .sort((first, second) => first.position - second.position || first.order - second.order)
            .map(entry => entry.value);
    }
}
