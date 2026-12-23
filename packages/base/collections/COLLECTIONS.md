# Durusu Base — Collections

`@durusu/base/collections` is the one place selection lives:

- **`SelectionModel`**: a selection that owns its values, as a table's rows have.
- **`ValueSelection`**: a selection over a value its owner keeps, as every list of options has.
- **`UniqueSelectionDispatcher`**: tells controls in a group, such as radio buttons, when one of them is selected.

## SelectionModel

```ts
import { SelectionModel } from '@durusu/base/collections';

const selection = new SelectionModel<User>(true);

selection.select(ada, grace);
selection.isSelected(ada); // true
selection.selected(); // [ada, grace]
```

The constructor takes four arguments, all optional:

| Argument            | Default | What it does                                                    |
| ------------------- | ------- | --------------------------------------------------------------- |
| `multiple`          | false   | Whether more than one value may be selected.                    |
| `initiallySelected` | none    | Values selected from the start. Selecting them emits no change. |
| `emitChanges`       | true    | Whether changes are emitted to listeners.                       |
| `compareWith`       | none    | Says whether two values are the same. See below.                |

### Changing the selection

| Method                    | What it does                                           |
| ------------------------- | ------------------------------------------------------ |
| `select(...values)`       | Selects values.                                        |
| `deselect(...values)`     | Deselects values.                                      |
| `setSelection(...values)` | Replaces the selection with the values.                |
| `toggle(value)`           | Selects a value that is not selected, or deselects it. |
| `clear(flushEvent?)`      | Deselects everything.                                  |

Each returns whether the selection changed, whether or not changes are emitted. Selecting what
is already selected, or deselecting what is not, returns false and emits nothing.

In single-selection mode, selecting a value deselects the one before it, in the same change.
Giving one of these methods several values throws.

For large arrays, use `bulk.select(values)`, `bulk.deselect(values)` and
`bulk.setSelection(values)`. They take an array, where spreading a large one into the methods
above can exceed the engine's limit on arguments.

### Reading the selection

`selected` is a signal of the selected values, in the order they were selected. A template or a computed signal that reads it updates when the selection changes, and only then: an operation that changes nothing leaves the same array in place.

`isSelected(value)`, `isEmpty()` and `hasValue()` read the same signal, so a computed signal that calls them follows the selection too:

```ts
readonly allSelected = computed(() => this.selection.allSelected(this.rows()));
```

`allSelected(values)`, `someSelected(values)` and `toggleAll(values)` work on a set of values, such as the rows of one page, and leave values outside it as they are. A select column's header box uses them.

`sort(predicate?)` sorts the selected values, and keeps them sorted as the selection changes. It takes a comparison function, as `Array.prototype.sort` does. On a single-selection model it does nothing.

### Listening to changes

```ts
const stop = selection.onChange(({ added, removed }) => this.save(added, removed));
```

Each operation emits at most one change, with every value it selected in `added` and every value it deselected in `removed`. The change is emitted once it has been made, so a listener that reads the model sees the new selection. A listener that changes the selection itself causes a change of its own, emitted after the one it heard.

`clear(false)` clears the selection at once, but holds its change back. The deselected values are emitted with the next change, even one that otherwise changes nothing. That lets a component replace a selection with one change rather than two.

`onChange` returns a function that removes the listener. `destroy()` removes every listener and leaves the selection as it is.

### Values that are equal without being the same object

By default, values are told apart by identity. When the values are objects that are rebuilt, as rows from a server are, give the model `compareWith`:

```ts
const selection = new SelectionModel<User>(
    true,
    [],
    true,
    (first, second) => first.id === second.id
);

selection.select({ id: 1, name: 'Ada' });
selection.isSelected({ id: 1, name: 'Ada Lovelace' }); // true
```

The model keeps the object it was first given. Selecting an equal one changes nothing, and
`setSelection` keeps equal values without reporting them as removed and added again.

## ValueSelection

A select, a listbox, a combobox or a chip listbox keeps its value itself, as a model input that a form writes. `ValueSelection` reads that value and writes changes back through one function, so it holds no copy that could drift.

```ts
import { sameValue, ValueSelection } from '@durusu/base/collections';

private readonly _selection = new ValueSelection({
  value: this.value,
  multiple: this.multiple,
  compareWith: this.compareWith,
  listed: computed(() => this.options().map(option => option.value())),
  limit: this.maxLength,
  commit: value => this._commit(value)
});
```

| Option            | What it does                                                                   |
| ----------------- | ------------------------------------------------------------------------------ |
| `value`           | The owner's value, one value or an array when `multiple`.                      |
| `multiple`        | Whether several values may be chosen.                                          |
| `compareWith`     | Says whether two values are the same choice.                                   |
| `commit`          | Writes the next value back, called only when the choice changed.               |
| `listed`          | Values in listed order. A multiple value keeps to it, with unlisted ones last. |
| `limit`           | Most values a multiple choice may hold.                                        |
| `noneShowsChosen` | Whether a value of none counts as chosen while nothing else is.                |

| Member                                        | What it does                                                              |
| --------------------------------------------- | ------------------------------------------------------------------------- |
| `values`, `empty`, `atLimit`                  | Signals of the chosen values, whether none are, and the limit.            |
| `has(value)`                                  | Whether a value is chosen.                                                |
| `pick(value)`                                 | Chooses one value, or toggles it in a multiple choice.                    |
| `add(values)`, `remove(values)`, `clear()`    | Change the choice. `add` reports `'added'`, `'limited'` or `'unchanged'`. |
| `toggleAll(values)`                           | Chooses all of them, or none when that changes nothing.                   |
| `allSelected(values)`, `someSelected(values)` | Whether all or only some of these values are chosen.                      |

`null` and `undefined` are no choice, as `isNoneValue` says. Pass `sameValue` as `compareWith` when
identity is what you mean, and the selection looks values up in a set.

## UniqueSelectionDispatcher

Radio buttons that share a `name` but not a parent must still uncheck each other. No component
owns all of them, so they talk through this service:

```ts
private readonly _dispatcher = inject(UniqueSelectionDispatcher);

constructor() {
    const stop = this._dispatcher.listen(({ id, name }) => {
        if (name === this.name() && id !== this.id) this.checked.set(false);
    });
    inject(DestroyRef).onDestroy(stop);
}

select(): void {
    this.checked.set(true);
    this._dispatcher.notify(this.id, this.name());
}
```

The dispatcher carries the id and the name, and each listener decides what that means for it.

- **Names are not scoped**, as with native radio buttons: two unrelated groups that both use
  `name="type"` hear each other.
- **A null name is no name.** It is not the same as an empty name, which a consumer can write.
- **Each `listen` call is a registration of its own**, even for the same function. It returns a function that removes it.
- **Errors are kept apart.** An error a listener throws goes to the `ErrorHandler`, and the other listeners still hear the selection. A listener removed while a selection is being sent does not hear it.

The service is shared by the whole application. Its listeners are removed when the application is destroyed.
