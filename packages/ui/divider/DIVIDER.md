# Durusu UI — Divider

A hairline that separates content: across a block, or upright between inline items. It can be inset to a list's text, and carry a label, or any content, in the line.

Prefer space to a line. Use a divider when space alone is ambiguous.

```html
<durusu-divider />

<durusu-divider>
  <span dividerLabel>or</span>
</durusu-divider>

<durusu-divider>
  <h3 dividerContent="start">Projects</h3>
  <button dividerContent="end" durusuButton="tonal">New project</button>
</durusu-divider>

<durusu-divider inset />
<durusu-divider orientation="vertical" />
```

```ts
import { Divider, DividerContent, DividerLabel } from '@durusu/ui/divider';
```

Import the standalone pieces you use, or `DividerModule` for all three.

## API

### `Divider`

Selector `durusu-divider`, exported as `durusuDivider`.

| Input         | Type                           | Default           | Notes                                                       |
| ------------- | ------------------------------ | ----------------- | ----------------------------------------------------------- |
| `orientation` | `'horizontal' \| 'vertical'`   | `horizontal`      | Across its block, or upright between inline items.          |
| `inset`       | `boolean`                      | config → `false`  | Horizontal only: starts the line at a list's text.          |
| `labelAlign`  | `'start' \| 'center' \| 'end'` | config → `center` | Where a label sits along the line.                          |
| `aria-label`  | `string`                       |                   | Names the divider, which makes it a separator. Blank: none. |

### `DividerLabel`

Selector `[dividerLabel]`. Puts its element in a horizontal divider's line, and names the divider.

| Input | Type     | Default   | Notes                                         |
| ----- | -------- | --------- | --------------------------------------------- |
| `id`  | `string` | generated | The divider's `aria-labelledby` points to it. |

### `DividerContent`

Selector `[dividerContent]`. Puts anything else in a horizontal divider's line.

| Input            | Type                           | Default  | Notes                                       |
| ---------------- | ------------------------------ | -------- | ------------------------------------------- |
| `dividerContent` | `'start' \| 'center' \| 'end'` | `center` | Where it sits. A bare attribute is centred. |

### Also exported

`DividerModule`, `provideDividerConfig`, `DividerConfig` and `DividerPosition`.

## The line

Horizontal, a 1px rule across its block in `outline-subtle`, the decorative hairline, as an `<hr>`. It is never drawn in `outline`: that colour is the edge of a control.

`inset` starts it 56px in, at a list's text: past its 16px padding, a 24px leading icon and the 16px gap after it. It runs to the end of its block. A vertical divider is never inset.

Vertical, it is a 24px line between a toolbar's groups or a row of figures. In a flex row it is centred, and in running text it sits on the line's middle.

It fills its place across, also in a column or a grid that centers its items. In a flex row it takes only the room that is left: give it `flex: 1`.

The divider has no margin of its own: the layout gives it its room, a flex or grid container's `gap`, a card's padding. Its line is 1px.

The inset, the vertical line, and a label or content at the start follow the text's direction.

## A label

`dividerLabel` on any element puts it in the line, in `label-small` and `on-surface-muted`: "or" between two ways to sign in, "Today" over a day's messages. `labelAlign` sets it in the centre, the line either side alike, or at the `start` or the `end`, flush to that edge, the line running to the other. The label is 12px from the line. A label too long for its line wraps. It keeps its own case: inside an uppercase menu header it stays as written.

## Content

`dividerContent` puts anything else in the line: a button, a group of them, a heading. Its value is where it sits, `start`, `center` (the default) or `end`, bound or written:

```html
<durusu-divider>
  <button dividerContent durusuButton="outlined">Add section</button>
</durusu-divider>

<durusu-divider>
  <div dividerContent role="group" aria-label="Paragraph">…</div>
</durusu-divider>
```

Several sit at once, a label among them, in order: the start, the centre, the end. The line fills between them: either side of what is in the centre or, with nothing there, one line from the start to the end. At the start or the end they are flush to the edge, and `label-gap` parts them from the line. The divider is as tall as its tallest slot, with the line on its middle. Crowded, each half of the line keeps 16px, `line-min-width`. The slots do not wrap onto a second row, so on a narrow screen keep them short, or few.

What meets the edge is the slot's box. A slot that shows its box, such as an outlined or tonal button, is flush with the edge. A text or icon button keeps its padding, so its text or icon sits a little in from the edge.

Only the divider's own children are shown, as a label or content. Wrapped in an `<ng-container>`, give the container `ngProjectAs="[dividerContent]"` (or `"[dividerLabel]"`). A slot that is not shown warns in development.

The divider lays out what it holds, never its spacing: a margin of your own on a slot, such as `margin: 0` on a heading, wins over the divider's room beside it. Set only `margin-block` there.

Labels and content are for horizontal dividers. A vertical divider hides them, and warns in development. Name a vertical divider with `aria-label` instead.

## Accessibility

- **Unnamed**, a divider is decoration: `role="presentation"`.
- **Named** by a label or `aria-label`, it is a `separator` with that name, for a line that separates groups of controls or that a reader should find, such as a chat's "New" line. A label names it through `aria-labelledby`, since a separator's content is not read. `aria-label` wins over a label. How much of a named separator a screen reader speaks varies: some read the name as they pass it, some only in their list of a page's parts.
- A vertical separator has `aria-orientation="vertical"`. Horizontal is a separator's own, so it is not said.
- **With content** it takes no role, since a separator's content is presentational and a button or heading in one would lose what it is. The line is drawn in CSS and is not in the accessibility tree, and the content reads as itself in the order of the page. `aria-label` on such a divider isdropped, with a warning in development: name the content it self. A label beside content is plain text.

In forced colours the line and the label take the system's text colour.

## Configuration

```ts
providers: [
  provideDividerConfig({
    inset: true,
    labelAlign: 'start'
  })
];
```

Each is also an input on the divider, which wins. Nested providers merge over the ones above them.

## Theming

```scss
@use '@durusu/ui' as durusu;

.chapter {
  @include durusu.divider-overrides(
    (
      line-width: 2px,
      line-color: durusu.token(primary),
      label-text-color: durusu.token(primary)
    )
  );
}
```

The mixin themes the dividers inside the element it is on. A name it does not know fails the build. Without Sass, set the same names as custom properties, `--duc-divider-<name>`, on any element.

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

`label-gap` also parts content from the line.

Stable classes: `duc-divider`, with `--horizontal`, `--vertical`, `--inset` and `--with-content`; `duc-divider__label` and `duc-divider__content`, each with `--start`, `--center` and `--end`.
