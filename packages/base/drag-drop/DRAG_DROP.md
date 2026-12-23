# Durusu Base — Drag and drop

`@durusu/base/drag-drop` moves elements with the pointer and the keyboard. It sorts lists, moves items between lists, nests rows in a tree, and lets an element be dragged freely, as a dialog's handle needs.

It is a set of plain classes for components that manage their own elements, as the table's row reordering and the picklist do. `DragRef` is one draggable element, `DropContainerRef` one list, `DragDropRegistry` routes a drag between lists, `KeyboardDrag` adds the keyboard, `DragGesture` reads the pointer and `AutoScroller` scrolls near an edge.

For layouts that are not lists, such as a calendar or a timeline, `DropGridRef` is a drop target made of equal cells, `GridKeyboardDrag` moves an item through it with the keyboard, and `ResizeRef` is a handle that changes a size a step at a time.

Drag and drop never moves anything in your data. A drop emits a `DropEvent` that says where the item came from and where it landed, and you apply it to your array with `moveItemInArray` or `transferArrayItem`.

## Sorting a list

```ts
import { DragRef, DropContainerRef } from '@durusu/base/drag-drop';

const container = new DropContainerRef(listElement, { orientation: 'vertical' });
const items = rows.map(row => new DragRef(row, { data: row.dataset['id'], threshold: 5 }));
container.withItems(items);
container.dropped.listen(event => this.apply(event));

// When the rows are destroyed.
for (const item of items) item.destroy();
container.destroy();
```

`withItems` must be given the items in document order. Call it again whenever the rows change, or pass `provideItems`, which the container calls when a drag starts.

## Moving items between lists

Register the containers with `DragDropRegistry`, set `connectedTo`, and call `registry.route(item, point)` from the item's `moved` listener. `canEnter` and `canSort` decide which items a container takes, and where they may land.

## Trees

A container with `mode: 'bands'` splits each row into three bands, `before`, `into` and `after`, so a tree can tell reordering from nesting. `edgeRatio`, 0.25 by default, is the share of the row each of the `before` and `after` bands takes.

In this mode the rows do not slide aside. The event says where the drop goes with `zone`, and with `target`, the row an `into` drop lands in. An item is never dropped into itself.

## Grids: calendars and timelines

A `DropGridRef` divides an element into equal columns and rows: a week's days and its 15 minute slots, or a timeline's people and its hours. Nothing in it is sorted. A drop says which cell the item's start landed in, and the app moves its data there.

```ts
import { DragRef, DropGridRef } from '@durusu/base/drag-drop';

const grid = new DropGridRef(weekBody, {
    columns: 7,
    rows: 96,
    span: item => ({ columns: 1, rows: slotsOf(item.data) }),
    canDrop: (cell, item) => !clashes(item.data, cell)
});
const drag = new DragRef(eventElement, { floating: true, data: shift });
const detach = grid.attach(drag);

grid.hovered.listen(({ target }) => (this.ghost = target)); // Where it would land, or null.
grid.dropped.listen(({ item, cell }) => this.move(item.data, cell));
```

- Items are created with `floating: true`. The item stays where it is, styled by `dub-drag--dragging`, and a preview follows the pointer.
- `span` says how many cells an item covers. A drop is held so that the whole span fits.
- `anchor` decides which cell is aimed at. With `start`, the item's start edge follows the pointer as it was grabbed and lands in the nearest cell, so an event grabbed by its middle keeps its place under the pointer. With `pointer`, the cell under the pointer is aimed at. `auto`, the default, uses `start` for items inside the grid's element and `pointer` for items dragged in from elsewhere, such as a list of jobs not yet scheduled.
- `canDrop` refuses a cell. `hovered` still reports it, with `allowed: false`, so that the app can show why, and a drop there does nothing.
- `connectedTo` lists other grids an item may go to. A list beside the calendar can be a grid of one cell, so that dragging an event onto it unschedules it.
- Columns run from the right in a right to left layout. The grid, or the nearest element around it that scrolls, scrolls near an edge, and the aimed cell follows the scroll.
- `cellAt`, `cellRect`, `cellSize`, `cellOf` and `fit` measure the grid, for an app that draws its own ghost or places items by hand.

The grid sets `dub-drop-grid` on its element, and `dub-drop-grid--receiving` while a drag is over it.

### Resizing

A `ResizeRef` is a handle, such as the bottom edge of a calendar event. It reports how many whole steps it has been pulled, and the app changes the length.

```ts
const resize = new ResizeRef(handle, {
    axis: 'y',
    step: () => grid.cellSize().height,
    limits: () => ({ min: 1 - slotsOf(shift), max: slotsLeftInDay(shift) })
});
resize.resized.listen(({ steps }) => (this.previewLength = slotsOf(shift) + steps));
resize.released.listen(({ steps, reason }) => reason === 'drop' && this.lengthen(shift, steps));
```

Steps are positive down, or towards the end edge across, which is the left in a right to left layout. A press on the handle never starts the drag of the element around it. A cancelled resize, with Escape for example, reports 0 steps. The handle gets `dub-resize-handle`, and `dub-resize-handle--resizing` while it is pulled.

### The keyboard in a grid

`GridKeyboardDrag` moves a focused item from cell to cell. Call `handleKey(event, item, grid, cell)` from the item's `keydown`, with the cell it starts in, and prevent the default when it returns true.

| Key                | What it does                                               |
| ------------------ | ---------------------------------------------------------- |
| Space or Enter     | Picks the item up, or drops it where it is.                |
| Arrows             | Move it one cell. Left and Right turn round right to left. |
| Page Up, Page Down | Move it `pageRows` rows, 4 by default.                     |
| Home, End          | Move it to the first or last column.                       |
| Escape             | Puts it back where it started.                             |
| Tab                | Abandons the move, and lets the focus go.                  |

The grid emits the same `hovered` and `dropped` events as for the pointer, with `source` set to `'keyboard'`. A refused cell can be passed over, but a drop there is turned down and the item stays picked up. `grab(item, grid, cell)` picks up an item from outside the grid, such as an unscheduled job, at a cell of the app's choosing.

Each step is announced. Pass `describe` to put a cell in words, such as "Tuesday, 10:30 with Wanjiru", and `messages` to change or translate the rest.

## The keyboard in a list

`KeyboardDrag` moves a focused item. Call `handleKey(event, item)` from the item's `keydown`, and prevent the default when it returns true.

| Key                | What it does                                                 |
| ------------------ | ------------------------------------------------------------ |
| Space or Enter     | Picks the item up, or drops it where it would land.          |
| Arrows on the axis | Move it one place: Up and Down in a vertical list.           |
| Arrows across it   | In a tree, nest the item into the row, or take it out again. |
| Home, End          | Move it to the first or last place.                          |
| Escape             | Puts it back where it started.                               |

The keyboard drop emits the same `DropEvent` as the pointer's, so one `drop()` handles both. Its targets come from the same rules, including `canSort`: a place the list refuses is passed over rather than walling the item in.

In a horizontal list laid out right to left, Left moves an item forward and Right moves it back, and the pointer reads the row from its right edge. `DropContainerRef.isRightToLeft()` says which way a list runs.

In a list, arrows across the axis are left to the page. Each step is announced through the `LiveAnnouncer`: "Grabbed. Item 1 of 4.", "Position 3 of 4.", "Dropped at position 3 of 4." To announce somewhere else, or in another language, pass `announce` and `KeyboardDragMessages` to `KeyboardDrag`.

## Scrolling during a drag

A container scrolls when a drag is near its edge, or the nearest element around it that scrolls does. The scroll speeds up the deeper into the edge the pointer goes, and stops when the drag ends.

The container measures its items once, when the drag starts, and moves those measurements by however far it has scrolled. Measuring on every move would force a layout each time, and would measure the offsets that move the items aside.

## Touch screens

By default, the gesture turns off the item's own touch gestures (`touch-action: none`), so that a touch drag moves the item instead of scrolling the page.

In a long list where every row is draggable, that would stop the list scrolling on a touch screen, since the rows cover it. For such lists, drag from a handle, create the `DragRef` with `touchAction: false`, and give the handle `touch-action: none` in a stylesheet. A touch anywhere else on the row then scrolls the list.

## Nested draggable elements

A draggable element inside another draggable element drags on its own when its `DragRef` is created with `nested: true`. A press on the inner one does not start the outer one.

## Styling

The engines set these classes, and the component that uses them styles them:

| Class                           | On                                            |
| ------------------------------- | --------------------------------------------- |
| `dub-drag`                      | every draggable element                       |
| `dub-drag--dragging`            | the item while it is dragged                  |
| `dub-drag__preview`             | the element following the pointer             |
| `dub-drag__placeholder`         | the element holding the item's place          |
| `dub-drop-container`            | every container                               |
| `dub-drop-container--dragging`  | a container while one of its items is dragged |
| `dub-drop-container--receiving` | a container while a drag is over it           |
| `dub-drop-grid`                 | every grid                                    |
| `dub-drop-grid--receiving`      | a grid while a drag is over it                |
| `dub-resize-handle`             | every resize handle                           |
| `dub-resize-handle--resizing`   | a resize handle while it is pulled            |

## Testing

Pointer drags are driven with the gestures from `@durusu/base/testing`. jsdom lays nothing out, so give the list and its rows boxes first:

```ts
import { movePointerTo, pressOn, releasePointer } from '@durusu/base/testing';

row.getBoundingClientRect = () => ({ x: 0, y: 20, left: 0, top: 20, right: 200, bottom: 40, width: 200, height: 20 }) as DOMRect;

pressOn(row, { clientX: 10, clientY: 25 });
movePointerTo({ clientX: 10, clientY: 75 });
releasePointer({ clientX: 10, clientY: 75 });
```

The press goes to the row, and the moves and release to the document, where the gesture listens. Every event has the pointer id 1, so they read as one gesture. For the keyboard, send `keydown` events to the focused item.
