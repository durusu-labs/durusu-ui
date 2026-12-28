# Durusu UI — Treeview

A hierarchy that can be expanded, navigated and chosen from: a project's files, a site map, an org chart, the regions a policy covers. Rows can be chosen one at a time, or several by the box at the start of each row, a parent's box checking everything under it.

For a flat list, a listbox or a select is simpler. For the trail to the page you are on, a breadcrumb. Beyond four levels, consider another way to navigate.

```ts
import { TreeviewModule } from '@durusu/ui/treeview';
```

```html
<durusu-treeview aria-label="Files" [nodes]="files" [(selectedKeys)]="selected" />
```

```ts
readonly files: TreeNode[] = [
    { key: 'src', label: 'src', children: [{ key: 'main.ts', label: 'main.ts' }] },
    { key: 'package.json', label: 'package.json' }
];
```

`TreeviewModule` brings `Treeview` (`durusu-treeview`, `exportAs: 'durusuTreeview'`) and its two templates, `TreeviewIcon` and `TreeviewLabel`. Each is standalone too.

## Anatomy

| Part   | Is                                                                                        |
| ------ | ----------------------------------------------------------------------------------------- |
| node   | A row: a `treeitem`, with the state layer.                                                |
| toggle | The chevron, for a node with children. A loading node shows a small spinner in its place. |
| box    | In `multiple`, a box at the row's start.                                                  |
| icon   | Optional: the `treeviewIcon` template.                                                    |
| label  | The node's `label`, or the `treeviewLabel` template.                                      |
| group  | The indented children: a `group` inside the parent's tree item.                           |

## What it is built on

| Part                              | From                                                                                       |
| --------------------------------- | ------------------------------------------------------------------------------------------ |
| Up, Down, Home, End and typeahead | `KeyManager`, `@durusu/base/a11y`                                                          |
| A group opening and closing       | the disclosure engine, `@durusu/base/disclosure`, as the accordion's and the collapsible's |
| The rows' state layer             | `row()` and `row-overlay()`, the option's                                                  |
| The boxes                         | `durusu-pseudo-checkbox`, `@durusu/ui/checkbox`                                            |
| A loading node's spinner          | `durusu-circular-progress`, `size="small"`                                                 |
| The filter                        | `durusu-field` and `durusuInput`                                                           |
| The scrollbar                     | the common `scrollbar-style()` mixin: a styled native scrollbar                            |

## Nodes

```ts
interface TreeNode<T = unknown> {
    key?: unknown;
    label: string;
    children?: readonly TreeNode<T>[];
    leaf?: boolean;
    loading?: boolean;
    disabled?: boolean;
    selectable?: boolean;
    data?: T;
}
```

The nodes are yours; the tree never changes one. What is open and what is chosen are the tree's state, as keys: a node's `key`, or what `trackBy` gives, or else the node itself. Give nodes keys, and a new copy of the data, from a fetch or a store, keeps both.

| Field               |                                                                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `label`             | The row's text, without a label template; typeahead and the filter read it.                                                     |
| `leaf`              | Unset, a node with children is a parent. `false`: a parent whose children are still to load. `true`: a leaf, whatever it holds. |
| `loading`           | A small spinner where the chevron is, and `aria-busy` on the row.                                                               |
| `disabled`          | Shown, reached by the keys and read, but never chosen.                                                                          |
| `selectable: false` | Can be opened and focused, not chosen: a heading in the tree.                                                                   |
| `data`              | Anything of yours, for the templates.                                                                                           |

## Inputs

| Input                           | Default                                              |                                                                                                                                                    |
| ------------------------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `nodes`                         | `[]`                                                 | The top-level nodes.                                                                                                                               |
| `trackBy`                       | `key`, then the node                                 | A node's key: `(node) => node.data.id`.                                                                                                            |
| `selectionMode`                 | config, `'single'`                                   | `none`, `single` or `multiple`.                                                                                                                    |
| `[(expandedKeys)]`              | `[]`                                                 | The open parents.                                                                                                                                  |
| `[(selectedKeys)]`              | `[]`                                                 | The chosen nodes; in `multiple`, the checked nodes without children.                                                                               |
| `aria-label`, `aria-labelledby` |                                                      | The tree's name. One of them is needed: the tree warns in development without. `aria-label` also names the filter.                                 |
| `disabled`                      | `false`                                              | Nothing can be chosen. Parents still open, to look.                                                                                                |
| `showFilter`                    | config, `false`                                      | A filter field above the rows.                                                                                                                     |
| `showCheckmark`                 | config, `false`                                      | In `single`, a check at the end of the chosen row, as an option's. A treeselect turns it on.                                                       |
| `filterWith`                    | the label contains the query, in any case and accent | `(node, query) => boolean`: your own match.                                                                                                        |
| `filterMode`                    | config, `'lenient'`                                  | `lenient` keeps everything under a match, as it was left open; `strict` only the matches and their path. Either opens the way down to every match. |

## Outputs

| Output            | Emits                                                                                              |
| ----------------- | -------------------------------------------------------------------------------------------------- |
| `nodeExpand`      | A parent opened: the time to fetch children it does not have yet.                                  |
| `nodeCollapse`    | A parent closed.                                                                                   |
| `nodeActivate`    | Enter, or a double click: open the file, go to the page.                                           |
| `selectionChange` | `{ nodes, keys }`: the chosen nodes; in `multiple`, every node fully checked, a parent among them. |

## Methods

`expand(node, { recursive })`, `collapse(node, { recursive })`, `toggle(node, { recursive })`, `expandAll()`, `collapseAll()`, `selectAll()`, `clearSelection()`, `focus()`, and `reveal(key, { focus })`, which opens the parents above a node and puts the keys on it: "reveal in tree". `query` is a signal of what is typed in the filter.

## Choosing

| Mode       | A press, or Space                                                | Also                                                                                                       |
| ---------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `none`     | Nothing: the tree is for finding your way.                       |                                                                                                            |
| `single`   | Chooses the row.                                                 | Enter chooses too.                                                                                         |
| `multiple` | Checks or clears the row's box, and every enabled node under it. | A parent is indeterminate while only some of the nodes under it are checked. Ctrl/⌘+A checks all, or none. |

A parent checked as far as it can be, a disabled node under it aside, is cleared by a press, so that an indeterminate parent can always be emptied. While a filter is typed, a parent checks only the nodes it shows.

A parent's own key in `selectedKeys` stands for every enabled node under it. A parent checked before its children load so has them checked as they come. The first change the user makes writes the keys of the nodes themselves.

A chosen row in `single` has the primary on its label and a primary tint under it, as a chosen option has. A checked row in `multiple` shows its choice by the box and the primary label, with no tint, as an option with a box does.

## Keyboard

| Key             |                                                                |
| --------------- | -------------------------------------------------------------- |
| ↓ ↑, Home, End  | The next row, the previous, the first, the last                |
| →               | Opens a parent; on an open one, goes to its first child        |
| ←               | Closes a parent; on a closed one or a leaf, goes to its parent |
| `*`             | Opens every parent beside the row                              |
| A letter        | The next row starting with it                                  |
| Space           | Chooses or checks the row                                      |
| Enter           | Activates it: `nodeActivate`; in `single`, chooses it too      |
| Ctrl/⌘+A        | In `multiple`, checks every node shown, or none                |
| ↓ in the filter | Into the rows                                                  |

On a right-to-left page → and ← swap, so that the key toward the text's end goes in. Disabled rows are reached, and read; they are never chosen. Enter and Space held down act once, and keys pressed on a control inside a label are that control's.

## Accessibility

The tree is a `tree`. Each node is a `treeitem` with its `aria-level`, `aria-setsize` and `aria-posinset`, named by its own label through `aria-labelledby`, so that its children's text never joins its name. A parent has `aria-expanded`, and its children sit in a `group` inside its tree item. A chosen row has `aria-selected` in `single`; in `multiple`, the tree is `aria-multiselectable` and each row has `aria-checked`, `mixed` for an indeterminate parent.

The rows take focus themselves, one of them the tab stop: the row the keys were last on, else the selected one, else the first. With no rows, the tree takes focus, so that its name and "Nothing here" are heard. When a parent closes over the focused row, focus moves to the parent.

The chevron is the row's, hidden from a reader, since `aria-expanded` says it: a press on it opens and closes, and chooses nothing. A double click opens a parent and activates the node.

## Opening and closing

A parent's group opens to its children's height and closes to nothing through the disclosure engine, the same motion as an accordion's: `expand-duration`, 250ms, in `easing-move`, the children fading in quicker. A closed group is inert at once, then hidden until found, so that find in page reaches its text and opens it. A group's rows are built from its first opening on, and kept.

What is open on the first render is drawn open, and while a filter is typed, groups open and close at once, with each key. Under reduced motion, nothing moves.

## Templates

```html
<durusu-treeview aria-label="Files" [nodes]="files">
    <ng-template treeviewIcon let-node let-expanded="expanded">
        <svg aria-hidden="true">…</svg>
    </ng-template>
    <ng-template treeviewLabel let-node>
        {{ node.label }}
        @if (node.data?.changes) {
            <durusu-badge>{{ node.data.changes }}</durusu-badge>
        }
    </ng-template>
</durusu-treeview>
```

`treeviewIcon` draws each row's icon, after the chevron and the box, at `icon-size` in `icon-color`. It is decoration, hidden from a reader. `treeviewLabel` takes the label's place. Both get the node, its `level`, whether it is `expanded` and whether it is `selected` (checked, in `multiple`). The chevron, the box and the indent stay the tree's.

## Lazy children

A node with `leaf: false` and no children can be opened: `nodeExpand` is the time to fetch them. Mark it `loading` while they come, then give it its children, in a new copy of the data:

```ts
async load(node: TreeNode) {
    if (node.children) return;
    this.nodes.update((nodes) => replace(nodes, { ...node, loading: true }));
    const children = await this.api.children(node.key);
    this.nodes.update((nodes) => replace(nodes, { ...node, loading: false, children }));
}
```

The row keeps its place and its focus: its key is the same.

## Configuration

```ts
providers: [
    provideTreeviewConfig({ selectionMode: 'multiple', showFilter: true }),
    provideTreeviewLabels({ filter: (tree) => `Filtrer ${tree}`, empty: 'Vide' })
];
```

| Config          | Default     |
| --------------- | ----------- |
| `selectionMode` | `'single'`  |
| `showFilter`    | `false`     |
| `showCheckmark` | `false`     |
| `filterMode`    | `'lenient'` |

| Label                | Default                                                            |
| -------------------- | ------------------------------------------------------------------ |
| `filter`             | `` (tree) => `Filter ${tree}` ``: the field's name and placeholder |
| `empty`, `noMatches` | `'Nothing here'`, `'No matches'`                                   |
| `loading`            | `'Loading'`: a loading node's spinner                              |

## Ripple

While the app's ripples are on, a pressed row ripples across its width. They are off by default; see [RIPPLE.md](../ripple/RIPPLE.md). A disabled row does not ripple. While they are on, the ripple is the press: the part keeps its hover tint rather than darkening as a whole.

## Theming

```scss
.sidebar-tree {
    @include durusu.treeview-overrides((
        indent: 16px,
        row-height: 2rem,
        row-padding-block: 4px,
        max-height: 24rem
    ));
}
```

The filter is a field, the boxes a checkbox's and the spinner a circular progress: their own overrides theme them.

With `max-height` set, a long tree scrolls under a styled native scrollbar, the filter staying above it, and the keyboard brings each row into view. Unset, `none`, the tree is as tall as its rows.

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

Hover and a press raise the state layer; the keyboard's row shows a ring, not a tint, unless `focus-overlay-opacity` is set. The guides are not drawn: a tree indents by level only.
