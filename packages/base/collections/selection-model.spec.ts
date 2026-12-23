import { computed } from '@angular/core';
import { SelectionChange, SelectionModel } from './selection-model';

/** Records every change a model publishes. */
function watch<T>(model: SelectionModel<T>): SelectionChange<T>[] {
    const changes: SelectionChange<T>[] = [];
    model.onChange(change => changes.push(change));
    return changes;
}

describe('SelectionModel', () => {
    describe('construction', () => {
        it('starts empty and single-selection by default', () => {
            const model = new SelectionModel<number>();

            expect(model.selected()).toEqual([]);
            expect(model.isEmpty()).toBe(true);
            expect(model.isMultipleSelection()).toBe(false);
        });

        // Preselection is not a change, and must not leak into the next one.
        it('preselects without carrying it into the first change', () => {
            const model = new SelectionModel<number>(true, [1, 2]);
            const changes = watch(model);

            model.select(3);

            expect(model.selected()).toEqual([1, 2, 3]);
            expect(changes).toHaveLength(1);
            expect(changes[0]?.added).toEqual([3]);
        });

        it('starts empty for an empty preselection array', () => {
            expect(new SelectionModel<number>(false, []).selected()).toEqual([]);
            expect(new SelectionModel<number>(true, []).isEmpty()).toBe(true);
        });

        it('rejects several initial values in single-selection mode', () => {
            expect(() => new SelectionModel<number>(false, [1, 2])).toThrowError(
                /single-value mode/
            );
        });
    });

    describe('select', () => {
        it('selects and reports the change', () => {
            const model = new SelectionModel<number>(true);
            const changes = watch(model);

            expect(model.select(1)).toBe(true);

            expect(model.isSelected(1)).toBe(true);
            expect(changes).toEqual([{ source: model, added: [1], removed: [] }]);
        });

        it('publishes several values as one change', () => {
            const model = new SelectionModel<number>(true);
            const changes = watch(model);

            model.select(1, 2, 3);

            expect(changes).toHaveLength(1);
            expect(changes[0]?.added).toEqual([1, 2, 3]);
        });

        it('reports no change for values already selected', () => {
            const model = new SelectionModel<number>(true, [1]);
            const changes = watch(model);

            expect(model.select(1)).toBe(false);
            expect(changes).toEqual([]);
        });

        it('reports only the new values of a partly selected batch', () => {
            const model = new SelectionModel<number>(true, [1]);
            const changes = watch(model);

            model.select(1, 2);

            expect(changes[0]?.added).toEqual([2]);
        });
    });

    describe('single selection', () => {
        it('replaces the previous value in one change', () => {
            const model = new SelectionModel<string>(false, ['a']);
            const changes = watch(model);

            model.select('b');

            expect(model.selected()).toEqual(['b']);
            expect(changes).toEqual([{ source: model, added: ['b'], removed: ['a'] }]);
        });

        it('rejects several values to every mutating method', () => {
            const model = new SelectionModel<number>();

            expect(() => model.select(1, 2)).toThrowError(/single-value mode/);
            expect(() => model.deselect(1, 2)).toThrowError(/single-value mode/);
            expect(() => model.setSelection(1, 2)).toThrowError(/single-value mode/);
        });

        it('ignores sort', () => {
            const model = new SelectionModel<number>(false, [1]);
            let evaluations = 0;
            const tracked = computed(() => {
                evaluations++;
                return model.selected();
            });
            tracked();

            model.sort();
            tracked();

            expect(evaluations).toBe(1);
        });
    });

    describe('deselect', () => {
        it('removes a value and reports it', () => {
            const model = new SelectionModel<number>(true, [1, 2]);
            const changes = watch(model);

            expect(model.deselect(1)).toBe(true);

            expect(model.selected()).toEqual([2]);
            expect(changes[0]?.removed).toEqual([1]);
        });

        it('reports no change for a value not selected', () => {
            const model = new SelectionModel<number>(true, [1]);
            const changes = watch(model);

            expect(model.deselect(5)).toBe(false);
            expect(changes).toEqual([]);
        });
    });

    describe('setSelection', () => {
        it('replaces the selection, reporting only what changed', () => {
            const model = new SelectionModel<number>(true, [1, 2, 3]);
            const changes = watch(model);

            expect(model.setSelection(2, 3, 4)).toBe(true);

            expect(model.selected()).toEqual([2, 3, 4]);
            expect(changes).toEqual([{ source: model, added: [4], removed: [1] }]);
        });

        it('reports no change for the same set', () => {
            const model = new SelectionModel<number>(true, [1, 2]);
            const changes = watch(model);

            expect(model.setSelection(2, 1)).toBe(false);
            expect(changes).toEqual([]);
        });

        // Repeating a selection that compares equal must not empty it.
        it('is idempotent for equal values', () => {
            interface Item {
                id: number;
            }
            const model = new SelectionModel<Item>(
                false,
                [],
                true,
                (first, second) => first.id === second.id
            );

            model.setSelection({ id: 1 });
            expect(model.selected().map(item => item.id)).toEqual([1]);

            model.setSelection({ id: 1 });
            expect(model.selected().map(item => item.id)).toEqual([1]);
        });

        it('clears when given nothing', () => {
            const model = new SelectionModel<number>(true, [1, 2]);

            model.setSelection();

            expect(model.isEmpty()).toBe(true);
        });

        it('switches a single-selection model', () => {
            const model = new SelectionModel<string>(false, ['a']);
            const changes = watch(model);

            model.setSelection('b');

            expect(model.selected()).toEqual(['b']);
            expect(changes).toEqual([{ source: model, added: ['b'], removed: ['a'] }]);
        });
    });

    describe('toggle', () => {
        it('selects and deselects in turn', () => {
            const model = new SelectionModel<number>(true);

            model.toggle(1);
            expect(model.isSelected(1)).toBe(true);

            model.toggle(1);
            expect(model.isSelected(1)).toBe(false);
        });
    });

    describe('clear', () => {
        it('removes everything and reports it', () => {
            const model = new SelectionModel<number>(true, [1, 2]);
            const changes = watch(model);

            expect(model.clear()).toBe(true);

            expect(model.isEmpty()).toBe(true);
            expect(changes).toEqual([{ source: model, added: [], removed: [1, 2] }]);
        });

        it('reports no change when already empty', () => {
            const model = new SelectionModel<number>(true);
            const changes = watch(model);

            expect(model.clear()).toBe(false);
            expect(changes).toEqual([]);
        });

        // Deferred publishing must not defer the state itself.
        it('updates the selection at once even without flushing', () => {
            const model = new SelectionModel<number>(true, [1, 2]);
            const changes = watch(model);

            model.clear(false);

            expect(model.selected()).toEqual([]);
            expect(changes).toEqual([]);
        });

        it('carries unflushed removals into the next change', () => {
            const model = new SelectionModel<number>(true, [1, 2]);
            const changes = watch(model);

            model.clear(false);
            model.select(3);

            expect(changes).toEqual([{ source: model, added: [3], removed: [1, 2] }]);
        });
    });

    describe('compareWith', () => {
        interface Tag {
            id: number;
            label: string;
        }
        const byId = (first: Tag, second: Tag) => first.id === second.id;

        it('treats equal values as one', () => {
            const model = new SelectionModel<Tag>(true, [], true, byId);

            model.select({ id: 1, label: 'first' });

            expect(model.select({ id: 1, label: 'copy' })).toBe(false);
            expect(model.selected()).toHaveLength(1);
        });

        it('keeps the value it already holds', () => {
            const original = { id: 1, label: 'original' };
            const model = new SelectionModel<Tag>(true, [original], true, byId);

            model.select({ id: 1, label: 'copy' });

            expect(model.selected()[0]).toBe(original);
        });

        it('answers and deselects by equality', () => {
            const model = new SelectionModel<Tag>(true, [{ id: 1, label: 'a' }], true, byId);

            expect(model.isSelected({ id: 1, label: 'other' })).toBe(true);
            expect(model.deselect({ id: 1, label: 'other' })).toBe(true);
            expect(model.isEmpty()).toBe(true);
        });

        it('keeps equal values through setSelection without reporting them', () => {
            const kept = { id: 1, label: 'kept' };
            const model = new SelectionModel<Tag>(
                true,
                [kept, { id: 2, label: 'dropped' }],
                true,
                byId
            );
            const changes = watch(model);

            model.setSelection({ id: 1, label: 'copy' }, { id: 3, label: 'new' });

            expect(model.selected().map(tag => tag.id)).toEqual([1, 3]);
            expect(model.selected()[0]).toBe(kept);
            expect(changes[0]?.added.map(tag => tag.id)).toEqual([3]);
            expect(changes[0]?.removed.map(tag => tag.id)).toEqual([2]);
        });
    });

    describe('reactivity', () => {
        // The values are read before and after, as a first read only proves a fresh evaluation.
        it('updates computeds that read the selection', () => {
            const model = new SelectionModel<number>(true);
            const count = computed(() => model.selected().length);
            const hasTwo = computed(() => model.isSelected(2));
            const empty = computed(() => model.isEmpty());
            expect([count(), hasTwo(), empty()]).toEqual([0, false, true]);

            model.select(1, 2);

            expect(count()).toBe(2);
            expect(hasTwo()).toBe(true);
            expect(empty()).toBe(false);
            expect(model.hasValue()).toBe(true);
        });

        // Only a change to the selection makes anything update.
        it('does not invalidate when nothing changed', () => {
            const model = new SelectionModel<number>(true, [1]);
            let evaluations = 0;
            const tracked = computed(() => {
                evaluations++;
                return model.selected();
            });
            tracked();

            model.select(1);
            model.deselect(9);
            model.setSelection(1);
            tracked();

            expect(evaluations).toBe(1);
        });

        it('returns a fresh array only when the selection changes', () => {
            const model = new SelectionModel<number>(true, [1]);
            const before = model.selected();

            model.select(1);
            expect(model.selected()).toBe(before);

            model.select(2);
            expect(model.selected()).not.toBe(before);
        });
    });

    describe('sort', () => {
        it('keeps insertion order until sorted', () => {
            const model = new SelectionModel<number>(true, [3, 1, 2]);

            expect(model.selected()).toEqual([3, 1, 2]);
        });

        it('sorts, and keeps sorting as the selection changes', () => {
            const model = new SelectionModel<number>(true, [3, 1]);
            expect(model.selected()).toEqual([3, 1]);

            model.sort((first, second) => first - second);
            expect(model.selected()).toEqual([1, 3]);

            model.select(2);
            expect(model.selected()).toEqual([1, 2, 3]);
        });

        it('uses the default sort without a predicate', () => {
            const model = new SelectionModel<string>(true, ['b', 'c', 'a']);

            model.sort();

            expect(model.selected()).toEqual(['a', 'b', 'c']);
        });
    });

    describe('change emission', () => {
        it('stays silent when emission is off, but still answers', () => {
            const model = new SelectionModel<number>(true, [], false);
            const changes = watch(model);

            expect(model.select(1)).toBe(true);
            expect(model.deselect(1)).toBe(true);
            expect(model.select(2)).toBe(true);
            expect(model.clear()).toBe(true);
            expect(changes).toEqual([]);
        });

        // The state is settled before anyone hears about it.
        it('has already applied the change when it publishes', () => {
            const model = new SelectionModel<number>(true, [1]);
            const seen: number[][] = [];
            model.onChange(() => seen.push(model.selected().slice()));

            model.select(2);
            model.deselect(1);

            expect(seen).toEqual([[1, 2], [2]]);
        });

        it('stops a listener through its removal function', () => {
            const model = new SelectionModel<number>(true);
            const changes: SelectionChange<number>[] = [];
            const stop = model.onChange(change => changes.push(change));

            stop();
            model.select(1);

            expect(changes).toEqual([]);
        });

        it('drops every listener on destroy, leaving the selection', () => {
            const model = new SelectionModel<number>(true, [1]);
            const changes = watch(model);

            model.destroy();
            model.select(2);

            expect(changes).toEqual([]);
            expect(model.selected()).toEqual([1, 2]);
        });

        // A listener that selects emits a change of its own, rather than spoiling the one it hears.
        it('publishes a change made from inside a listener separately', () => {
            const model = new SelectionModel<number>(true);
            const changes: SelectionChange<number>[] = [];
            model.onChange(change => {
                changes.push({ ...change, added: [...change.added], removed: [...change.removed] });
                if (change.added.includes(1)) model.select(2);
            });

            model.select(1);

            expect(changes.map(change => change.added)).toEqual([[1], [2]]);
            expect(model.selected()).toEqual([1, 2]);
        });
    });

    // Spreading this many values into the methods that take separate values exceeds the
    // engine's limit on arguments.
    describe('bulk', () => {
        const many = Array.from({ length: 200_000 }, (_entry, index) => index);

        it('selects, deselects and replaces large arrays', () => {
            const model = new SelectionModel<number>(true);

            expect(model.bulk.select(many)).toBe(true);
            expect(model.selected()).toHaveLength(200_000);

            expect(model.bulk.deselect(many.slice(0, 100_000))).toBe(true);
            expect(model.selected()).toHaveLength(100_000);

            expect(model.bulk.setSelection([1, 2])).toBe(true);
            expect(model.selected()).toEqual([1, 2]);
        });

        it('behaves like the variadic forms', () => {
            const bulk = new SelectionModel<number>(true);
            const variadic = new SelectionModel<number>(true);

            bulk.bulk.select([1, 2, 3]);
            variadic.select(1, 2, 3);

            expect(bulk.selected()).toEqual(variadic.selected());
        });
    });
});
