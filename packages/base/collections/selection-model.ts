import { Signal, computed, signal } from '@angular/core';
import { Listeners } from '@durusu/base/utils';

/** Event emitted when the selection of a `SelectionModel` changes. */
export interface SelectionChange<T> {
    /** The model whose selection changed. */
    source: SelectionModel<T>;
    /** The values that were selected. */
    added: T[];
    /** The values that were deselected. */
    removed: T[];
}

/** Creates the error thrown when several values are given to a single selection model. */
export function getMultipleValuesInSingleSelectionError(): Error {
    return Error(
        '[durusu-selection-model] Cannot select several values in single-value mode. Pass one ' +
            'value, or create the model with `multiple` set to true.'
    );
}

/** The selection of one or more values from a list. */
export class SelectionModel<T> {
    private readonly _selection = new Set<T>();

    /** Version of the selection, changed by every change to `_selection` and by nothing else. */
    private readonly _version = signal(0);

    private readonly _changes = new Listeners<SelectionChange<T>>();

    private _addedToEmit: T[] = [];
    private _removedToEmit: T[] = [];

    /** Whether the current operation changed the selection. */
    private _changedInOperation = false;

    /** How the selected values are sorted, or undefined when they keep their order. */
    private _sort: { predicate: ((first: T, second: T) => number) | undefined } | undefined;

    /** The selected values, in the order they were selected unless `sort` was called. */
    readonly selected: Signal<readonly T[]> = computed(() => {
        this._version();
        const values = Array.from(this._selection);
        if (this._sort) values.sort(this._sort.predicate);
        return values;
    });

    /** Versions of `select`, `deselect` and `setSelection` that take an array. */
    readonly bulk: Readonly<{
        select: (values: readonly T[]) => boolean;
        deselect: (values: readonly T[]) => boolean;
        setSelection: (values: readonly T[]) => boolean;
    }> = {
        select: values => this._select(values),
        deselect: values => this._deselect(values),
        setSelection: values => this._setSelection(values)
    };

    /** Whether more than one value may be selected. */
    constructor(
        private readonly _multiple = false,
        initiallySelected?: readonly T[],
        private readonly _emitChanges = true,
        public compareWith?: (first: T, second: T) => boolean
    ) {
        if (initiallySelected?.length) {
            this._verifyValueAssignment(initiallySelected);
            for (const value of initiallySelected) this._markSelected(value);
            // The values selected from the start are not a change.
            this._addedToEmit = [];
            this._changedInOperation = false;
        }
    }

    /** Selects values. */
    select(...values: T[]): boolean {
        return this._select(values);
    }

    /** Deselects values. */
    deselect(...values: T[]): boolean {
        return this._deselect(values);
    }

    /** Replaces the selection with the given values. */
    setSelection(...values: T[]): boolean {
        return this._setSelection(values);
    }

    /** Selects a value that is not selected, or deselects one that is. */
    toggle(value: T): boolean {
        return this.isSelected(value) ? this.deselect(value) : this.select(value);
    }

    /** Deselects every value. */
    clear(flushEvent = true): boolean {
        this._changedInOperation = false;
        this._unmarkAll();
        const changed = this._changedInOperation;
        if (flushEvent) this._notify();
        return changed;
    }

    /** Whether a value is selected. */
    isSelected(value: T): boolean {
        this._version();
        return this._selection.has(this._getConcreteValue(value));
    }

    /** Whether nothing is selected. */
    isEmpty(): boolean {
        this._version();
        return this._selection.size === 0;
    }

    /** Whether anything is selected. */
    hasValue(): boolean {
        return !this.isEmpty();
    }

    /** Sorts the selected values, and keeps them sorted as the selection changes. */
    sort(predicate?: (first: T, second: T) => number): void {
        if (!this._multiple) return;
        this._sort = { predicate };
        // The order of `selected` changes, though the set does not.
        this._invalidate();
    }

    /** Whether every one of these values is selected, which is false for none. */
    allSelected(values: readonly T[]): boolean {
        return values.length > 0 && values.every(value => this.isSelected(value));
    }

    /** Whether some but not all of these values are selected. */
    someSelected(values: readonly T[]): boolean {
        return values.some(value => this.isSelected(value)) && !this.allSelected(values);
    }

    /** Selects all of these values or, when they are all selected, deselects them. */
    toggleAll(values: readonly T[]): boolean {
        return this.allSelected(values) ? this._deselect(values) : this._select(values);
    }

    /** Whether more than one value may be selected. */
    isMultipleSelection(): boolean {
        return this._multiple;
    }

    /** Registers a listener for changes to the selection. */
    onChange(listener: (change: SelectionChange<T>) => void): () => void {
        return this._changes.listen(listener);
    }

    /** Removes every listener. The selection is left as it is. */
    destroy(): void {
        this._changes.clear();
    }

    /** Selects values, emits the change, and says whether there was one. */
    private _select(values: readonly T[]): boolean {
        this._verifyValueAssignment(values);
        this._changedInOperation = false;
        for (const value of values) this._markSelected(value);
        const changed = this._changedInOperation;
        this._notify();
        return changed;
    }

    /** Deselects values, emits the change, and says whether there was one. */
    private _deselect(values: readonly T[]): boolean {
        this._verifyValueAssignment(values);
        this._changedInOperation = false;
        for (const value of values) this._unmarkSelected(value);
        const changed = this._changedInOperation;
        this._notify();
        return changed;
    }

    /** Replaces the selection, emits the change, and says whether there was one. */
    private _setSelection(values: readonly T[]): boolean {
        this._verifyValueAssignment(values);
        this._changedInOperation = false;
        const oldValues = Array.from(this._selection);
        const incoming = new Set(values.map(value => this._getConcreteValue(value)));

        for (const value of values) this._markSelected(value);
        for (const value of oldValues) {
            if (!incoming.has(this._getConcreteValue(value, incoming))) {
                this._unmarkSelected(value);
            }
        }

        const changed = this._changedInOperation;
        this._notify();
        return changed;
    }

    /** Emits the values collected since the last change, if there are any. */
    private _notify(): void {
        if (!this._addedToEmit.length && !this._removedToEmit.length) return;

        const change: SelectionChange<T> = {
            source: this,
            added: this._addedToEmit,
            removed: this._removedToEmit
        };
        this._addedToEmit = [];
        this._removedToEmit = [];
        this._changes.emit(change);
    }

    /** Adds a value to the selection, deselecting the others in single selection mode. */
    private _markSelected(value: T): void {
        const concrete = this._getConcreteValue(value);
        if (this._selection.has(concrete)) return;

        if (!this._multiple) this._unmarkAll();
        this._selection.add(concrete);
        this._invalidate();
        this._changedInOperation = true;
        if (this._emitChanges) this._addedToEmit.push(concrete);
    }

    /** Removes a value from the selection. */
    private _unmarkSelected(value: T): void {
        const concrete = this._getConcreteValue(value);
        if (!this._selection.has(concrete)) return;

        this._selection.delete(concrete);
        this._invalidate();
        this._changedInOperation = true;
        if (this._emitChanges) this._removedToEmit.push(concrete);
    }

    /** Removes every value from the selection. */
    private _unmarkAll(): void {
        for (const value of Array.from(this._selection)) this._unmarkSelected(value);
    }

    /** Throws when several values are given to a single selection model. */
    private _verifyValueAssignment(values: readonly T[]): void {
        if (values.length > 1 && !this._multiple) {
            throw getMultipleValuesInSingleSelectionError();
        }
    }

    /** Makes everything that reads the selection update. */
    private _invalidate(): void {
        this._version.update(version => version + 1);
    }

    /**
     * Gets the value already held that `compareWith` says is the same as a value, 
     * or the value itself.
     */
    private _getConcreteValue(inputValue: T, selection?: Set<T>): T {
        if (!this.compareWith) return inputValue;

        for (const selectedValue of selection ?? this._selection) {
            if (this.compareWith(inputValue, selectedValue)) return selectedValue;
        }
        return inputValue;
    }
}
