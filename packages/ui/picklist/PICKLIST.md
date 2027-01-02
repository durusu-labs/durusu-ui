# Picklist

Two lists and the buttons between them: move items from a list to choose from into a list of those chosen, and put either list in order. The columns a report shows, the people a project gives access to, the stories a sprint takes.

Use it when both the chosen set and its order matter. When order does not matter, a multiple `durusu-select` or a `durusu-listbox` takes less room; for a few options, checkboxes do.

```ts
import { PicklistModule } from '@durusu/ui/picklist';
```

```html
<durusu-picklist
    aria-label="Project access"
    sourceLabel="People"
    targetLabel="Members"
    [(source)]="people"
    [(target)]="members"
    [displayWith]="name"
    [trackBy]="id"
>
    <ng-template picklistItem [picklistItemOf]="people()" let-person>
        <img [src]="person.photo" alt="" /> {{ person.name }}
    </ng-template>
</durusu-picklist>
```

`PicklistModule` brings `durusu-picklist` and its `picklistItem` template. Each is standalone too. The picklist's `exportAs` is `durusuPicklist`.

## Anatomy

| Part              |                                                                                                                                      |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Source and target | Two `durusu-listbox`es, `multiple`, each as wide as its share of the row, with `12rem` of rows.                                      |
| Headings          | Each list's name in semibold `title-small`, inside the list's frame.                                                                 |
| Filters           | Optional: a `durusu-input-group` with a `durusuInput` under each heading, inside the frame.                                          |
| Move buttons      | A column of four outlined, medium `durusuIconButton="outlined"`s between the lists, with 16px icons: move, move all, back, back all. |
| Reorder buttons   | Optional: up, top, down and bottom, the same buttons, on the outer side of each list.                                                |
| Rows              | `durusu-option`s, with the option's box, colour and states.                                                                          |

The parts sit in a row, 12px apart, and the buttons 8px apart:

```
reorder buttons · source · move buttons · target · reorder buttons
```

## What it is built on

| Part                                                           | From                                                                                        |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Each list, its rows, keys, selection, empty line and scrollbar | `Listbox`, `@durusu/ui/listbox`                                                             |
| The rows                                                       | `ListOption`, `@durusu/ui/option`                                                           |
| The buttons                                                    | `IconButton`, `@durusu/ui/button`                                                           |
| The filters                                                    | `Field`, `@durusu/ui/field`, and `TextInput`, `@durusu/ui/input`                            |
| Dragging                                                       | `DragRef`, `DropContainerRef`, `DragDropRegistry`, `AutoScroller`, `@durusu/base/drag-drop` |
| "2 items added to Members"                                     | `LiveAnnouncer`, `@durusu/base/a11y`                                                        |

Each list is held by an internal pane, which owns its filter, its selection and its drop container, and asks the picklist through a token for the rest.

## The lists

Each list is a multiple listbox named by its heading. Every row has a box, and a selected row takes the primary colour on its label. The rows take focus themselves, so each list is one tab stop. A list with no rows takes focus itself, and says "No items", or "No matches" when its filter leaves none.

A move takes the **selected rows shown**, in list order, and leaves a disabled one behind. They arrive at the end of the other list, selected, so the next step, a reorder or a move back, needs no new selection. When focus was in the picklist, it follows them, to the first one moved. Each move is announced: "2 items added to Members".

A move button is disabled while it would move nothing: move while its list has no selection, move all while its list shows no enabled row. A reorder button is disabled while it would change nothing.

## Keyboard

| Key                                  | In a list                                                |
| ------------------------------------ | -------------------------------------------------------- |
| ↑ ↓, Home, End                       | Move between rows, past disabled ones                    |
| A letter                             | The next row whose text starts with it                   |
| Space                                | Toggle the row                                           |
| Shift with ↑ ↓, Space or a click     | Extend the selection from the last row picked on its own |
| Ctrl or ⌘ with Shift and Home or End | Select to the first or last row                          |
| Ctrl or ⌘ with A                     | Select every row shown; again, none                      |
| Enter                                | Move the selection to the other list                     |
| Alt with ↑ ↓                         | Move the selection a step within its list                |
| ↓ in the filter                      | Into the rows                                            |

A click toggles a row, as Space does. A double click moves its row across. The buttons say which way they move and to which list, by name: "Move selected to Members".

## API

### Inputs

| Input          | Type                                  | Default                                                    |                                                                                                                                 |
| -------------- | ------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `[(source)]`   | `readonly T[]`                        | `[]`                                                       | The items to choose from, written back as a new array on every move.                                                            |
| `[(target)]`   | `readonly T[]`                        | `[]`                                                       | The items chosen, in order, written back as a new array on every change.                                                        |
| `sourceLabel`  | `string`                              | the labels' `source`                                       | The source's heading and name.                                                                                                  |
| `targetLabel`  | `string`                              | the labels' `target`                                       | The target's heading and name.                                                                                                  |
| `displayWith`  | `(item: T) => string`                 | the item as text                                           | An item's text: a row without a template, the filter, typeahead.                                                                |
| `trackBy`      | `(item: T) => unknown`                | the item                                                   | What makes an item itself, such as an ID: a new copy keeps its selection.                                                       |
| `itemDisabled` | `(item: T) => boolean`                | none                                                       | Items that stay where they are: shown, not selected, not moved.                                                                 |
| `showFilter`   | `boolean`                             | config, `false`                                            | A filter field over each list.                                                                                                  |
| `filterWith`   | `(item: T, query: string) => boolean` | its text contains the query, whatever its case and accents | Your own match: several fields, or the start of the text.                                                                       |
| `dragDrop`     | `boolean`                             | config, `false`                                            | Dragging between the lists, and within a list that reorders.                                                                    |
| `reorder`      | `boolean \| PicklistSide`             | config, `true`                                             | Up, top, down and bottom buttons beside a list, and Alt with an arrow: `true` for both lists, `'source'` or `'target'` for one. |
| `disabled`     | `boolean`                             | `false`                                                    | Shows what is where; nothing moves.                                                                                             |
| `aria-label`   | `string`                              |                                                            | The whole picklist's name, when no heading on the page gives it one.                                                            |

### Outputs

| Output            | Emits                                                                                                          |
| ----------------- | -------------------------------------------------------------------------------------------------------------- |
| `transferred`     | `PicklistTransfer<T>`: `{ items, from, to }`, items moved across, by a button, a key, a double click or a drop |
| `reordered`       | `PicklistReorderEvent<T>`: `{ side, items }`, a list in its new order                                          |
| `selectionChange` | `PicklistSelection<T>`: `{ side, items }`, the selection in a list                                             |

### Methods

| Method                         |                                                                                 |
| ------------------------------ | ------------------------------------------------------------------------------- |
| `moveSelected(from)`           | Moves a list's selection to the other list.                                     |
| `moveAll(from)`                | Moves every enabled row a list shows.                                           |
| `reorderSelected(side, where)` | Moves a list's selection `'up'`, `'down'`, to the `'top'` or to the `'bottom'`. |
| `selectAll(side)`              | Selects every enabled row a list shows.                                         |
| `clearSelection(side?)`        | Clears one list's selection, or both.                                           |

`reorderItems(items, moving, where)` is exported too: the same step, for a list of your own. A step moves each item past its unselected neighbour, so a block keeps its shape. While a list is filtered, a step passes the rows shown, and those filtered out keep their places.

### The item template

```html
<ng-template
    picklistItem
    [picklistItemOf]="people()"
    let-person
    let-side="side"
    let-selected="selected"
>
```

Without one, a row is its `displayWith` text. The context, `PicklistItemContext<T>`, carries the item as `$implicit`, its `label`, the `side` it is in, and whether it is `selected` or `disabled`. Give it the items with `[picklistItemOf]`, and under `strictTemplates` `let-person` is typed as one of them.

A dragged row's copy follows the pointer at the end of the body, so style a template by its own classes, not by a class on the page around the picklist.

## Drag and drop

With `dragDrop`, a row drags to the other list, and within its own list while `reorder` is on for that list. A selected row brings the rest of its selection; a disabled row does not drag. The rows stay where they are: a 2px `primary` line in the gap between them shows where the drop will land, or along the top of an empty list. The row that follows the pointer takes the drag state layer, `opacity-drag`, and `elevation-2`, and the place it left fades.

Dragging is an enhancement: the buttons and keys do everything it does. A touch on a row still scrolls the list, so on a phone the buttons move items.

## Layout

The picklist is a size container. Under `40rem` of its own width, the parts stack in the same order, each group of buttons in a row: the source's reorder buttons, source, the move buttons, target, its reorder buttons. The move arrows then turn to point down and up. A right-to-left page mirrors the row and the arrows.

## States

| State              |                                                                                           |
| ------------------ | ----------------------------------------------------------------------------------------- |
| Selected row       | The option's checked box and primary label colour, with no tint.                          |
| Keyboard in a list | The option's focus layer on the row, and the listbox's 2px `primary` ring around the box. |
| Disabled row       | The option's faded text; skipped by the keys; never moved.                                |
| Disabled picklist  | Every list and button disabled, `aria-disabled` on the group.                             |
| Dragging           | The drop line, the lifted row, and its faded place.                                       |

## Accessibility

- The host is a `group`, named by `aria-label`.
- Each list is a `listbox` with `aria-multiselectable`, named by its heading.
- The empty line sits outside the listbox, which holds options only, and describes it.
- Moves and reorders are announced through the live announcer.
- Each button group is a named `group`: "Reorder People", "Move items", "Reorder Members".

## Configuration

```ts
providers: [
    providePicklistConfig({ showFilter: true, dragDrop: true }),
    providePicklistLabels({ source: 'Disponibles', target: 'Choisis' })
];
```

| Config       | Default |
| ------------ | ------- |
| `showFilter` | `false` |
| `dragDrop`   | `false` |
| `reorder`    | `true`  |

| Label                                         | Default                                                                                  |
| --------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `source`, `target`                            | `'Available'`, `'Selected'`                                                              |
| `transfer`                                    | `'Move items'`: the move buttons' group                                                  |
| `moveSelectedTo`, `moveAllTo`                 | `` (list) => `Move selected to ${list}` ``, `` (list) => `Move all to ${list}` ``        |
| `reorder`                                     | `` (list) => `Reorder ${list}` ``: the reorder buttons' group                            |
| `moveUp`, `moveTop`, `moveDown`, `moveBottom` | `'Move up'`, `'Move to top'`, `'Move down'`, `'Move to bottom'`                          |
| `filter`                                      | `` (list) => `Filter ${list}` ``: a filter's name and placeholder                        |
| `empty`, `noMatches`                          | `'No items'`, `'No matches'`                                                             |
| `moved`                                       | `` (count, list) => `${count} items added to ${list}` ``, with "item" for one, announced |
| `reordered`                                   | `` (list) => `${list} reordered` ``, announced                                           |

## Theming

The picklist's tokens theme the frame: its spacing, the lists' height, the headings, the drop line and the dragged row. The lists are listboxes, the rows options and the buttons icon buttons, so `listbox-overrides()`, `option-overrides()` and `button-overrides()` theme them.

Set them on a class around the picklists they theme:

```scss
.brand-picklist {
    @include durusu.picklist-overrides(
        (
            gap: 24px,
            list-height: 16rem
        )
    );
    @include durusu.listbox-overrides(
        (
            background-color: durusu.token(surface-subtle)
        )
    );
}
```

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

The dragged row is drawn at the end of the body, in a frame with the picklist's own classes. Tokens set for every picklist reach it; tokens set under a class around one picklist do not. Its ground and corners are the listbox's defaults.
