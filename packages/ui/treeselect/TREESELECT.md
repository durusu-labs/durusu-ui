# Durusu UI — Treeselect

`<durusu-treeselect>` picks one node, or several, from a hierarchy that opens in a panel under the field: a select whose list is a tree. It draws its own box, with its hover, focus, invalid and disabled states. A `durusu-field` round it gives it its label, its hints and its errors, and outside a field it needs an `aria-label`. The height of its box is the field's `size`, or else `provideTreeselectConfig({ size })`. In a `durusu-input-group` it gives up its box and sits in the group's.

```html
<durusu-field>
    <label fieldLabel>Delivery city</label>
    <durusu-treeselect placeholder="Choose a city" [nodes]="places" [(value)]="city" />
    <durusu-hint>Any region, country or city.</durusu-hint>
</durusu-field>
```

```ts
import { Treeselect } from '@durusu/ui/treeselect';
```

Import the standalone `Treeselect`, or `TreeselectModule`, which also brings the treeview's `TreeviewIcon` and `TreeviewLabel` templates.

It is built from the design system's own parts: the field is the select's (chevron, placeholder, clear button, field control), the panel is the select's panel, the list in it is the treeview, and a multiple treeselect's values are the chips package's in-field chips.

Use a treeselect when the choices form a hierarchy: places, folders, teams, categories. For a flat list use the select, and for a hierarchy that stays on the page use the treeview.

## `<durusu-treeselect>`

| Input              | Type                          | Default                     | Notes                                                                         |
| ------------------ | ----------------------------- | --------------------------- | ----------------------------------------------------------------------------- |
| `nodes`            | `readonly TreeNode<T>[]`      | `[]`                        | The treeview's nodes. Never changed.                                          |
| `value`            | `unknown`, two-way            | `null`                      | A node's key, or `null`; with `multiple`, an array of keys.                   |
| `multiple`         | `boolean`                     | `false`                     | Boxes on every row, chips in the field, the panel stays open. Set once.       |
| `expandedKeys`     | `readonly unknown[]`, two-way | `[]`                        | The open parents, kept between openings.                                      |
| `trackBy`          | `(node) => unknown`           | `node.key`, then node       | What the value holds for a node.                                              |
| `placeholder`      | `string`                      | `''`                        | Shown while nothing is chosen. Never a node.                                  |
| `showPath`         | `boolean`                     | config → `false`            | A single treeselect shows "Europe / France / Paris".                          |
| `groupChips`       | `boolean`                     | config → `true`             | One chip for a parent whose every node is checked.                            |
| `showFilter`       | `boolean`                     | treeview config → `false`   | The treeview's filter at the top of the panel.                                |
| `filterWith`       | `(node, query) => boolean`    | label contains, any case    | The treeview's match.                                                         |
| `filterMode`       | `'lenient' \| 'strict'`       | treeview config → `lenient` | What the filter keeps around a match.                                         |
| `showClear`        | `boolean`                     | config → `false`            | A button in the field that clears the choice, once there is one.              |
| `loading`          | `boolean`                     | `false`                     | A spinner replaces the chevron; with no nodes yet, the panel says "Loading…". |
| `disabled`         | `boolean`                     | `false`                     | Also set by a disabled form control.                                          |
| `required`         | `boolean`                     | `false`                     | Besides any validator of its form.                                            |
| `showErrors`       | `ShowErrors`                  | config → `touched`          | When an invalid treeselect shows its errors.                                  |
| `panelClass`       | `string \| string[]`          | config → none               | Classes on the overlay pane, for scoped theming.                              |
| `id`               | `string`                      | generated                   | The combobox's.                                                               |
| `aria-label`       | `string`                      | —                           | The name outside a field; it names the panel's tree too.                      |
| `aria-labelledby`  | `string`                      | —                           | Read before the field's label.                                                |
| `aria-describedby` | `string`                      | —                           | Read before the field's hints or errors.                                      |

| Output            | Payload                 | Notes                                                                                                           |
| ----------------- | ----------------------- | --------------------------------------------------------------------------------------------------------------- |
| `valueChange`     | `unknown`               | From the two-way `value`, for any change, a form's included.                                                    |
| `selectionChange` | `TreeselectChange<T>`   | `{ source, value, nodes }`: the user chose, checked, removed a chip or cleared.                                 |
| `nodeExpand`      | `TreeNode<T>`           | A parent opened in the panel: load children it does not have yet.                                               |
| `nodeCollapse`    | `TreeNode<T>`           | A parent closed in the panel.                                                                                   |
| `openChange`      | `boolean`               | Two-way, `[(open)]`: whether the panel is open. An open it refuses, as while disabled, sets it back to `false`. |
| `opened`          | `void`                  | Once the panel has entered.                                                                                     |
| `closed`          | `TreeselectCloseReason` | Once the panel has left: `'click'`, `'escape'`, `'tab'`, `'select'`, or `undefined` from `close()`.             |

| Member                          | Notes                                                               |
| ------------------------------- | ------------------------------------------------------------------- |
| `open()`, `close()`, `toggle()` | It does not open while disabled, or with no nodes unless `loading`. |
| `clear()`                       | Chooses nothing, as the clear button does.                          |
| `focus(options?)`               | Focuses the combobox.                                               |
| `panelOpen`                     | Signal.                                                             |
| `selected`                      | Signal: the chosen nodes, in reading order.                         |
| `empty`                         | Signal: nothing shows as chosen.                                    |

`exportAs: 'durusuTreeselect'`.

### Rows

The panel's rows are the treeview's. Its `treeviewIcon` and `treeviewLabel` templates, put inside the treeselect, draw them, with the same context: the node, `level`, `expanded` and `selected`.

```html
<durusu-treeselect [nodes]="folders" [(value)]="target">
    <ng-template treeviewIcon let-node let-expanded="expanded">
        <svg aria-hidden="true">…</svg>
    </ng-template>
</durusu-treeselect>
```

A node's own fields decide the rest, as in a treeview: `disabled` nodes show and are read but are never chosen, `selectable: false` nodes open but are never chosen, `leaf: false` with no children loads them on `nodeExpand`, and `loading` puts a spinner on the row.

### Anatomy

- **Field**: the field's control. It holds a `combobox`, which takes focus and shows the chosen node's label, its path, or the placeholder, then the clear button and a chevron.
- **Chips**: with `multiple`, a grid of in-field chips before the combobox, which wrap and grow the field.
- **Panel**: the select's surface, in a body-level overlay, as wide as the treeselect's box, holding a treeview. The filter, when there is one, stays put, and the rows scroll under it.

### States

- The field takes the field's hover, focus, invalid and disabled states.
- **Open**: the field keeps its focused 2px `primary` edge, wherever focus is, and the chevron turns over in 150ms.
- **Chosen**: in the panel, the treeview's primary tint and `primary` text; with `multiple`, its checked and indeterminate boxes.
- **Loading**: a small spinner in the chevron's place and `aria-busy` on the combobox; with no nodes yet, one muted "Loading…" line in the panel.

## The value

- Single: a node's key, or `null`. Any node can be chosen, a parent too, unless it is disabled or `selectable: false`.
- Multiple: the keys of the checked nodes without children, in the tree's reading order. A parent is checked when every node under it is, and a parent's box checks every enabled node under it, as in the treeview. A parent's own key stands for every enabled node under it, and so for those that load later.
- A key with no node yet, as one still loading, is kept, and shows once its node comes. A multiple value keeps such keys after the known ones.
- Keys are compared with `===`, as the treeview does: use strings or numbers, or a `trackBy`.

## Chips

A multiple treeselect shows its choice as chips, in reading order. With `groupChips`, the default, a parent whose every node is checked is one chip, so "Engineering" stands for its three teams; removing it unchecks them all. Off, each checked node has its own chip.

A disabled node stays checked: its chip has no remove button, and removing a parent's chip leaves it checked. A disabled treeselect's chips have none either.

The combobox says how many are chosen ("3 selected"), which the chips show on screen.

## Forms

Signal, reactive or template-driven, as the select: `[formField]`, `formControlName` or `[formControl]`, `[(ngModel)]`. The treeselect is its own value accessor, and reads its form's disabled and required states and when to show errors through `FormBinding`. Closing the panel counts as a visit: the form is touched, even if focus went elsewhere.

## Keyboard

On the combobox:

| Key                       | Does                                                                                                          |
| ------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Enter, Space, ↓, ↑, Alt+↓ | Opens, with the chosen row's parents open; focus moves to the filter, else the chosen row, else the first row |
| Delete                    | Clears the choice, while the clear button shows                                                               |
| ←, Backspace              | With chips, to the last chip (→ on a right-to-left page)                                                      |

Opened before its nodes have loaded, the combobox keeps focus until they come. Enter and Space held down act once.

In the panel, the treeview's keys, and:

| Key                     | Does                                                                                                 |
| ----------------------- | ---------------------------------------------------------------------------------------------------- |
| ↓ ↑, Home, End, letters | Move between rows                                                                                    |
| → ←                     | Open a parent or go in; close it or go to the parent                                                 |
| `*`                     | Opens every parent beside the row                                                                    |
| Enter, Space            | Single: choose and close. Multiple: check or uncheck, a parent's whole branch                        |
| Ctrl+A                  | Multiple: check every enabled node, or none                                                          |
| Escape, Alt+↑           | Close without a change; focus back on the combobox                                                   |
| Tab, Shift+Tab          | Close, and move on from the combobox. With a filter, they move between the filter and the rows first |

On a chip: ← → move between chips and on to the combobox, Home and End go to the first chip and the combobox, Delete and Backspace remove it, and Escape goes back to the combobox.

## Accessibility

- The combobox is `role="combobox"` with `aria-haspopup="tree"`, `aria-expanded`, and `aria-controls` on the panel's `tree` while open. The field's label names both.
- Focus moves into the tree, whose rows take focus themselves, as the treeview's do: each says its level, its place among its siblings, and whether it is open, chosen or checked.
- The chips are a `grid` named "Chosen", reached by the arrows from the combobox, never a tab stop of their own.
- In development, a treeselect with no name warns once it has rendered.

## Theming

`treeselect-overrides()` themes the field's parts and the panel, with the select's values:

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

`treeview-overrides()` themes the rows, `chip-overrides()` the chips, and `field-overrides()` the box. The panel renders in a body-level overlay, so reach it from `:root` or the pane's `panelClass`:

```scss
@use '@durusu/ui' as durusu;

.brand-pane {
    @include durusu.treeselect-overrides((panel-border-radius: durusu.token(radius-2xl)));
    @include durusu.treeview-overrides((row-border-radius: durusu.token(radius-full)));
}
```

The panel's rows are drawn as the select's options: as tall, padded and rounded, with the same hover, press and chosen tint. The keyboard's row takes the option's focus layer rather than the treeview's ring, and in single selection the chosen row ends in the option's check.

## Configuration

```ts
provideTreeselectConfig({ showClear: true, showPath: true, groupChips: false, panelClass: 'brand-pane' });
provideTreeselectLabels({
    clear: 'Effacer',
    loading: 'Chargement…',
    chips: 'Choisis',
    selectedCount: (count) => `${count} choisis`,
    path: (labels) => labels.join(' › ')
});
```

The panel's tree reads the treeview's config and labels too: its filter's words, "Nothing here", "No matches".
