# Durusu UI — Cursor

A pointer with a name tag: the mark of another person on a shared board, document or canvas. The cursor is drawn only. It never takes the mouse, the keyboard or a text selection, so whatever is under it stays in reach.

```html
<durusu-cursor color="info">
  Tomás
  <span cursorMessage>editing…</span>
</durusu-cursor>
```

```ts
import { Cursor, CursorMessage, CursorPointer } from '@durusu/ui/cursor';
```

Or, for an NgModule, `CursorModule`: the cursor, its message and its custom pointer.

## API

`durusu-cursor` (`exportAs: 'durusuCursor'`):

| Input   | Type     | Default            | Notes                                                            |
| ------- | -------- | ------------------ | ---------------------------------------------------------------- |
| `color` | `Color`  | config → `primary` | Colour role of the pointer and the tag.                          |
| `x`     | `number` | none               | Pixels from the left edge of the positioned ancestor to the tip. |
| `y`     | `number` | none               | Pixels from the top edge of the positioned ancestor to the tip.  |

| Content           | Is                                                         |
| ----------------- | ---------------------------------------------------------- |
| default           | The title: the person's name.                              |
| `[cursorMessage]` | A second line under the title, such as "editing…".         |
| `[cursorPointer]` | A drawing that replaces the arrow, in the cursor's colour. |

`provideCursorConfig({ color })` sets the colour of every cursor under it that names none.

## Slots

- **Pointer.** An arrow with a thin edge in the surface colour, which keeps it readable over any content. Its tip is the top left corner of the cursor.
- **Title.** The content of the cursor. One line, cut with an ellipsis at `tag-max-width`.
- **Message.** Optional, under the title and lighter.

A cursor with no title and no message is the pointer alone. A message with no title is a tag with one line.

An element with `cursorPointer` replaces the arrow: an `<svg>`, an image or a styled element. It is `pointer-size` square unless it sets its own size, its top left corner is the point the cursor is at, and `currentColor` is the cursor's colour.

```html
<durusu-cursor color="tertiary">
  <svg cursorPointer viewBox="0 0 16 16" fill="currentColor"><circle cx="5" cy="5" r="5" /></svg>
  Mei
</durusu-cursor>
```

## Position

With no `x` and no `y` the cursor sits in the flow of the page, like a badge, which suits a legend or a list of people. Setting either places it: the cursor leaves the flow and its tip sits `x` pixels across and `y` pixels down from the top left corner of the nearest positioned ancestor. A missing coordinate is 0.

```html
<div class="board" style="position: relative">
  @for (person of people(); track person.id) {
  <durusu-cursor [color]="person.color" [x]="person.x" [y]="person.y">{{ person.name }}</durusu-cursor>
  }
</div>
```

`x` and `y` are measured from the left in every text direction, as pointer events are. The pointer keeps its hand and the tag stays on its right in right-to-left text. The text in the tag follows the direction.

A placed cursor appears at its first point and glides to each new one over `move-duration`. The default, 150ms, smooths positions that arrive several times a second. Lengthen it when they arrive now and then, and shorten it when they arrive with every movement:

```scss
.board {
  @include durusu.cursor-overrides(
    (
      move-duration: 700ms,
      move-easing: durusu.token(easing-move)
    )
  );
}
```

Under reduced motion the cursor jumps to the new point.

The cursor sets no `z-index`. Cursors that come after the board's content in the template are drawn over it. A cursor near an edge can reach outside the board, so clip the board (`overflow: hidden` or `clip`) when that would widen the page.

## Color

`color` takes a colour role: `primary`, `secondary`, `tertiary`, `success`, `warning`, `danger` or `info`. The pointer and the tag are filled with the role, and the text takes its `on-` colour.

A colour that comes from data, such as one a person picked, goes on the cursor as custom properties:

```html
<durusu-cursor
  [style.--duc-cursor-background-color]="person.color"
  [style.--duc-cursor-text-color]="person.textColor"
>
  {{ person.name }}
</durusu-cursor>
```

## Accessibility

- The pointer is hidden from assistive technology. The title and the message are plain text.
- The cursor has no role and is never focusable. It ignores the pointer (`pointer-events: none`) and cannot be selected.
- Moving cursors are not announced. When who is present matters, list the people elsewhere on the page, such as in an avatar group, and hide the cursors with `aria-hidden="true"`.
- In forced colors the tag takes a text-coloured edge and the pointer the text colour.

## Theming

`cursor-overrides()` sets the tokens in [TOKENS.md](./TOKENS.md): the pointer's size and edge, the tag's offset, padding, corner and largest width, the message's opacity, the colours, the glide and the font.

```scss
.presenter {
  @include durusu.cursor-overrides(
    (
      pointer-size: 24px,
      tag-offset: 16px,
      tag-border-radius: 4px
    )
  );
}
```
