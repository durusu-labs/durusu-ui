# Durusu UI — Splitter

Panes side by side or stacked, with a gutter between each two that resizes them: a sidebar and its page, an editor over a terminal, a mail client's three panes. A gutter moves by pointer and by key, and a pane can collapse and be restored where it was.

For panes shown one at a time, use tabs. For a panel over the page, use a drawer.

```ts
import { SplitterModule } from '@durusu/ui/splitter';
```

```html
<durusu-splitter aria-label="Mail">
    <durusu-splitter-pane label="Folders" size="240px" minSize="180px" collapsible>
        <nav aria-label="Folders">…</nav>
    </durusu-splitter-pane>
    <durusu-splitter-pane minSize="30">…</durusu-splitter-pane>
</durusu-splitter>
```

`SplitterModule` brings `durusu-splitter` (`Splitter`) and `durusu-splitter-pane` (`SplitterPane`). Each is standalone too.

The splitter fills what it is given: a row of panes needs a height from its container, a stack a width.

## Anatomy

| Part                   | Is                                                                                                                            |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `durusu-splitter`      | The host: a `group` holding the panes, each drawn in a box of its own, and a gutter between each two.                         |
| `durusu-splitter-pane` | One pane: its sizes, whether it collapses, its name. It draws nothing where it is written.                                    |
| gutter                 | The gap between two panes, 1px by default, with a hairline in its middle and an invisible 1.5rem band to grab. A `separator`. |
| handle                 | The grip on the gutter: a pill, or three dots in a gap. `handle="none"` leaves the line alone.                                |
| corner                 | Where a nested splitter's gutter ends on this one's, across: a square grab that moves both.                                   |

A pane's content sits in a scroller of its own, padded 16px (`pane-padding`), with the system's thin native scrollbar. Content that fills its pane, such as an editor or a nested splitter, sets `flush` on the pane and takes `block-size: 100%`.

## Sizes

A size is a share of the room between the gutters, `30` or `'30%'`, or a length, `'240px'`. Any size or bound may be either.

| Pane input      | Default |                                                                                           |
| --------------- | ------- | ----------------------------------------------------------------------------------------- |
| `size`          | unset   | Where it starts. Panes without one share what the others leave equally.                   |
| `minSize`       | `0`     | The least it can be moved to, unless it collapses.                                        |
| `maxSize`       | `100%`  | The most it can be moved to.                                                              |
| `collapsible`   | `false` | Whether it can collapse.                                                                  |
| `collapsedSize` | `0`     | Its size collapsed. At 0 its content is out of sight and out of reach; a rail keeps some. |
| `[(collapsed)]` | `false` | Whether it is collapsed, two way. Only a `collapsible` pane collapses.                    |
| `flush`         | `false` | Its content goes to its edges, with no `pane-padding`.                                    |
| `label`         | `''`    | Its name, which the gutter after it takes.                                                |

A size asked for is kept where the bounds allow, and the other panes give way. Bounds that cannot all hold, such as minimums over 100%, get as near as they can, with a warning in development, whenever they come about: a pane added, or a room narrowed under pixel minimums.

A pane sized in pixels keeps its width as the room changes, as a sidebar does, and the others take the difference, keeping their ratio. A narrow room may squeeze it to its bounds, and a wider one gives its width back. Once moved, it keeps the width it was moved to.

Panes nobody has moved stand in a new room as if they had opened there. Moved ones that a narrow room squeezed go back to where they were moved once there is room again.

A pane that comes or goes under an `@if` leaves the rest as they were: a new one gets its `size`, or an equal share, and the others share what is left in proportion. A removed pane's room goes to the rest the same way.

`size` is where a pane starts. Afterwards the sizes are the splitter's, and `setSizes()` moves them.

## The splitter

| Input          | Default                |                                                                                                                                                                                                                        |
| -------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `orientation`  | config, `'horizontal'` | `horizontal`, side by side; `vertical`, stacked.                                                                                                                                                                       |
| `disabled`     | `false`                | Every gutter held still: the lines stay, the handles and the grab go, and the gutters leave the tab order.                                                                                                             |
| `bordered`     | config, `false`        | A `radius-xl` edge in `outline-subtle` around the panes.                                                                                                                                                               |
| `handle`       | config, `'pill'`       | The grip on each gutter: `pill`; `dots`, an ellipsis of three dots in the gutter where it is a gap, and the line alone where it is not; or `none`, the line alone, with a band that lights on it, as in a code editor. |
| `stateKey`     | unset                  | Keeps the sizes under this key and comes back to them. Unique on the page.                                                                                                                                             |
| `stateStorage` | config, `'local'`      | `local`, or `session` for the tab only.                                                                                                                                                                                |
| `aria-label`   |                        | The group's name.                                                                                                                                                                                                      |

| Output        | Emits                                                                                                                                                                  |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `resizeStart` | A drag first moves. A click or a double click is no drag.                                                                                                              |
| `resizeMove`  | The sizes move under a drag or a key: for what must keep up, such as a chart redrawn. Not when nothing moved.                                                          |
| `resizeEnd`   | Once a drag is done, a key comes up, or a gutter's toggle collapses or restores a pane: for what is costly, such as a layout sent to a server. A held arrow ends once. |

Each carries a `SplitterResize`, `{ sizes, gutter }`: every share in percent, and the gutter, counted from 0. Methods do not emit; a pane's `collapsedChange` does. A drag cancelled with Escape emits `resizeMove` with the sizes back, then `resizeEnd`.

| Member                                  |                                                                                                             |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `sizes()`                               | Each pane's share, in percent. A signal.                                                                    |
| `setSizes(sizes)`                       | Every share at once; collapsed panes keep theirs. A size that is not a number, or under 0, changes nothing. |
| `reset()`                               | Every pane back to its `size`, and restored.                                                                |
| `collapse(i)`, `expand(i)`, `toggle(i)` | Collapse or restore a collapsible pane, as its `collapsed` does.                                            |
| `clearState()`                          | Forgets the kept sizes.                                                                                     |

`exportAs: 'durusuSplitter'`; the pane's is `durusuSplitterPane`.

## Collapsing

A collapsible pane collapses four ways: Enter or a double click on its gutter, dragging past halfway between its minimum and its collapsed size, its `collapsed` set, or `collapse()`. Its room goes to the open pane after it, or before it if it is last. Restored, it comes back at the size it had, taken from that neighbour first. Collapsing and restoring take 250ms on `easing-move`; a drag follows the pointer with no easing.

The last open pane does not collapse, nor one whose room the open panes cannot take because their maximums would leave a gap. Told to, its `collapsed` is set back to false: the two-way binding says what is drawn. Dragged past halfway, such a pane stops at its minimum. If every open pane goes, under an `@if`, a collapsed one left alone is restored.

A gutter serves the pane before it, or the one after if that one cannot collapse. A pane collapsed to nothing leaves its gutter at the splitter's edge, with the handle and the grab band just inside it.

Dragged short of halfway, a pane stops at its minimum; dragged back past halfway, it opens at its minimum. By key it does not snap: an arrow restores a collapsed pane at its minimum, and Enter collapses it.

Collapsed to nothing, a pane's content is `inert` at once and hidden once it has eased shut, and focus inside it moves to its gutter rather than to the page. A rail, collapsed to a `collapsedSize`, stays in reach, and its content reads `collapsed` to show its labels or not. A pane is collapsed only at its collapsed size: where that is larger than its minimum, a pane dragged under it is open and small.

## Kept sizes

With a `stateKey`, the sizes are kept each time they settle, never in the middle of a drag, and read when the splitter is made or its `stateKey` changes, as when a user opens another workspace. A key with nothing kept takes the sizes as they are. Each collapsed pane is kept open, so that it is restored where it was; whether it is collapsed is yours to keep, through `[(collapsed)]`. Kept sizes for another number of panes, or that are not numbers, are ignored, and so is storage that refuses.

Keep sizes per user where the layout is a workspace.

## Keyboard

Each gutter is a tab stop.

| Key                 |                                                                              |
| ------------------- | ---------------------------------------------------------------------------- |
| ← →                 | Moves it 1% (`keyboardStep`), side by side. Right to left they swap.         |
| ↑ ↓                 | Moves it 1%, stacked.                                                        |
| Shift with an arrow | Moves it 10% (`largeKeyboardStep`).                                          |
| Page Up, Page Down  | Moves it 10%.                                                                |
| Home, End           | The pane before at its minimum, at its maximum, as far as the others allow.  |
| Enter               | Collapses or restores the pane it serves, once per press.                    |
| Escape              | Puts back a drag under way. With none, it is the page's, so a dialog closes. |

With Alt, Ctrl or ⌘ held, a key is the browser's and the system's: back, a tab.

## Pushing on

A gutter moves the two panes beside it. Once the pane it shrinks is at its minimum, the rest of the move passes on to the open panes beyond, the nearest first, as a code editor's views do: drag the first of five gutters far enough and every column after it comes down to its minimum. The pane it grows stops at its maximum. A collapsed pane is passed over and stays collapsed, and no pane is collapsed by a push. Keys push the same way.

## Corners

Where a nested splitter's gutter ends on a gutter of the splitter it is in, across it, the outer gutter has a corner: a square as wide as the grab band, centred where the lines meet, with a move cursor. Under the pointer it lights both gutters; dragged, it moves both, each along its own axis, and each splitter emits its own `resizeStart`, `resizeMove` and `resizeEnd`. Escape puts both back. A double click on a corner collapses nothing.

A corner needs the nested splitter to reach the line: put it in a `flush` pane. A pane's padding keeps the gutters apart, and no corner is drawn; so is none for a nested splitter `disabled`, or along the same axis. The corners follow the gutters as they move, as the window resizes and as panes collapse, a frame behind. They are a pointer's shortcut: by key each gutter moves on its own. None is drawn on the server.

## Pointer

A drag captures the pointer, so it carries on off the splitter, and frames in the panes let the pointer through while it runs. Text is not selected and the resize cursor holds while it runs. A drag follows the pointer under a scaled ancestor, such as a zoomed canvas. The grab band is 1.5rem wide and invisible, centred on the hairline, and 2.75rem under a coarse pointer. Only the primary button of the primary pointer drags; a second finger is ignored. A pointer that cannot be captured, such as a synthetic one, drags uncaptured.

A drag reads the layout once, as it starts, and a move only sets sizes. It ends where it is if the splitter is `disabled` under it, or its panes change.

## Beside a scrollbar

A pane that scrolls puts its scrollbar against the gutter after it, side by side, or above the one below it, stacked: right to left, the bar is on the left, against the same gutter. The grab band would cover the bar there, and its thumb could be neither dragged nor wheeled. So as the pointer comes over a gutter, the band looks for a scroller beside the line at that point, in the pane or anywhere inside it, as a nested splitter's pane or an editor's, whose bar faces the line within the band's reach. It finds classic bars and overlay bars, which take no room but still cover the scroller's edge. That side is left to the scrollbar, and the band lies wholly on the other side; a corner moves over with it. With a scrollbar on both sides, the band narrows to `indicator-width` around the line. The line itself is always grabbed. A press on a bar the band had not yet left goes to no drag.

A finger has no hover: under touch the band is not moved, and the pane is scrolled by swiping.

## States

- Hover: the line and the handle turn `primary`, after the `hover-delay`. Without a handle, a band `indicator-width` across lights instead of the line. The cursor is a resize cursor.
- Drag: the line, or the band, and the handle stay `primary`.
- Keyboard focus: a 2px `primary` ring around the handle; without a handle, the band in the ring's colour. A drag focuses the gutter with no ring.
- Disabled: the hairline stays; the handle and the grab go.

## Accessibility

- The splitter is a `group`, named by its `aria-label`.
- Each gutter is a focusable `separator`, as the WAI-ARIA window splitter pattern has it: `aria-controls` the pane before it, `aria-valuenow` that pane's share in percent, and `aria-valuemin` and `aria-valuemax` its bounds, with its collapsed size as the least when it can collapse. Its name is that pane's `label`, else the labels' `separator`: "Folders, separator, 25".
- `aria-orientation` is the line's: `vertical` between panes side by side.
- Held still, a gutter is a static separator: no value and no tab stop.
- A pane collapsed to nothing is `inert`.
- A pane whose content overflows, with nothing inside that Tab reaches, as a log, takes focus itself so its keys scroll it, with a ring inside its edge. With a `label` it is a `region` of that name. With a link or a field inside, it is scrolled from there and is no tab stop of its own.
- In forced colours the line and the handle take the system's colours, and `Highlight` when dragged or focused.

## Configuration

```ts
providers: [
    provideSplitterConfig({ keyboardStep: 2, stateStorage: 'session', bordered: true }),
    provideSplitterLabels({ separator: 'Redimensionner les volets' })
];
```

| Config              | Default        |
| ------------------- | -------------- |
| `orientation`       | `'horizontal'` |
| `keyboardStep`      | `1`, percent   |
| `largeKeyboardStep` | `10`, percent  |
| `stateStorage`      | `'local'`      |
| `bordered`          | `false`        |
| `handle`            | `'pill'`       |

A step under 0, or not a number, falls back to its default, with a warning in development.

| Label       | Default          |
| ----------- | ---------------- |
| `separator` | `'Resize panes'` |

## Theming

```scss
.editor {
    @include durusu.splitter-overrides((
        pane-padding: 0,
        handle-color: transparent
    ));
}
```

A code editor's gutters: lit once the pointer rests 300ms, so a pointer passing over lights nothing. With `handle="dots"`, a gutter that is a gap, at least as wide as a dot, shows an ellipsis of three dots in it; a gutter that is a line shows the line alone, and a 4px band lights on it, as with `handle="none"`. The dots are `dot-size` across and `dot-gap` apart. The splitter measures its gutters, so a gap set by a token or a class turns the dots on and off as it changes.

```html
<durusu-splitter class="workbench" aria-label="Workbench" handle="dots">…</durusu-splitter>
```

```scss
.workbench {
    @include durusu.splitter-overrides((
        indicator-width: 4px,
        hover-delay: 300ms
    ));
}
```

Panes a gap apart, as cards, with no line until the band lights:

```scss
.dashboard {
    @include durusu.splitter-overrides((
        gutter-width: 12px,
        line-width: 0
    ));
}
```

`gutter-width` is the gap and `line-width` the line in its middle; the grab band, `hit-area-size`, is centred on it whatever the gap.

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

Under reduced motion the ease is the theme's capped duration.

Each pane is its own stacking context, so that content raised inside it stays under the gutters' grab bands.

Tokens are named for what they paint and the property they set: `-color`, `-border-radius`, `-width` across the line, `-length` along it. A state is a prefix: `hover-gutter-color`.
