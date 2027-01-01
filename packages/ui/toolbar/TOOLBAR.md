# Durusu UI — Toolbar

A bar that groups a title and the actions that belong to one surface: an editor's formatting, a table's bulk actions, an app's top bar. It is one stop in the tab order, as the ARIA toolbar: Tab comes in on the control last used, the arrows move between the controls, Home and End go to the ends, and Tab leaves. Actions that do not fit collapse into a trailing "More" menu.

```html
<durusu-toolbar>
  <h2 toolbarTitle>Invoices</h2>
  <button durusuIconButton toolbarItem aria-label="Filter">
    <durusu-icon name="filter" />
  </button>
  <button durusuIconButton toolbarItem aria-label="Download">
    <durusu-icon name="download" />
  </button>
  <durusu-toolbar-separator />
  <button durusuButton="filled">New invoice</button>
</durusu-toolbar>
```

```ts
import { Toolbar, ToolbarItem, ToolbarSeparator, ToolbarTitle } from '@durusu/ui/toolbar';
// or every part at once
import { ToolbarModule } from '@durusu/ui/toolbar';
```

The controls are your own: icon buttons, buttons, toggle buttons and groups, a menu's trigger, a search field. The toolbar lays them out, moves focus between them, and collapses the ones you mark when the bar runs out of room.

## When to use one

A toolbar is for a set of controls that act on one thing. Its one tab stop keeps the page's tab order short. A screen reader says "toolbar", and its users then expect the arrows, so `role="toolbar"` written by hand, without them, is a broken promise: use this instead.

- Use icon buttons, each named with `aria-label`, for frequent actions, and a text button for the primary one.
- Its text icon buttons are neutral: their icons are `on-surface`, as `color="neutral"` draws them, so the bar reads as one surface and the primary action stands out. Write them as `durusuIconButton` with no colour. A labelled text button, a filled one, and a button given a colour role other than `primary`, such as `color="danger"`, keep their colour. For primary icons, set the `icon-button-text-color` token to `primary`.
- At most one filled button, placed last. A second warns in development.
- An app-level top bar is the same recipe.

A row of buttons that are not one set, such as a dialog's actions or a form's Save and Cancel, is no toolbar. Leave those as buttons, each a tab stop.

## Anatomy

1. **The bar**: 56px tall, `surface`, with an `outline-subtle` hairline along its bottom edge and 16px at its ends. Its controls sit 8px apart, centred in its height.
2. **The title** (`[toolbarTitle]`), optional: `title-medium`. It takes the room left, which pushes the controls after it to the end, and ends in an ellipsis when it is too long.
3. **Separators** (`<durusu-toolbar-separator>`), optional: upright 24px hairlines between groups of actions.
4. **The "More" button**, a neutral text icon button at the end, only while something is collapsed.

## API

### `<durusu-toolbar>`, `[durusuToolbar]`

`Toolbar`, exported as `durusuToolbar`. The attribute form puts it on an element of your own, such as a `<header>`.

| Input                           | Type                         | Default          | Description                                                                                                 |
| ------------------------------- | ---------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------- |
| `orientation`                   | `'horizontal' \| 'vertical'` | `'horizontal'`   | A bar, moved along by ← and →; or a column, by ↑ and ↓. Sets `aria-orientation`.                            |
| `wrap`                          | `boolean`                    | config, `true`   | Whether the arrows go round, from the last control to the first.                                            |
| `sticky`                        | `boolean`                    | `false`          | Whether the bar sticks to the top of what scrolls it. It gains `elevation-2` once content scrolls under it. |
| `moreLabel`                     | `string`                     | labels, `'More'` | The name of the "More" button and its menu.                                                                 |
| `aria-label`, `aria-labelledby` | `string`                     | unset            | Its name. Unset, its title names it. With neither, development warns.                                       |

| Method            | Description                                                                              |
| ----------------- | ---------------------------------------------------------------------------------------- |
| `focus(options?)` | Focuses its tab stop: the control last used, else the first.                             |
| `controls()`      | Its controls, in order: those that can take focus, and are shown.                        |
| `measure()`       | Measures again what fits, after a change it can't see, such as a control's longer label. |

### Parts

| Part                                               | Class              | Description                                                                                      |
| -------------------------------------------------- | ------------------ | ------------------------------------------------------------------------------------------------ |
| `[toolbarTitle]`                                   | `ToolbarTitle`     | The title. Takes the room left, and names the toolbar. Input `id`.                               |
| `[toolbarItem]`                                    | `ToolbarItem`      | A control, or a group of them, that may collapse into the "More" menu. Its value names its item. |
| `<durusu-toolbar-separator>`, `[toolbarSeparator]` | `ToolbarSeparator` | A `role="separator"` hairline across the run: vertical in a bar, horizontal in a column.         |
| `<durusu-toolbar-spacer>`, `[toolbarSpacer]`       | `ToolbarSpacer`    | `aria-hidden` room that pushes the controls after it to the end, for a bar with no title.        |

## The "More" menu

Mark the actions that may collapse with `toolbarItem`. When the bar runs out of room, they collapse, from the last one back, into a menu behind a "More" button at the bar's end. Unmarked controls never collapse: keep the title, the primary action and any field unmarked.

```html
<durusu-toolbar aria-label="Editor">
  <button durusuIconButton toolbarItem aria-label="Undo">…</button>
  <durusu-toolbar-separator />
  <durusu-toggle-group toolbarItem multiple aria-label="Text style" [(value)]="marks">
    <button durusuToggleButton value="bold" aria-label="Bold">…</button>
    <button durusuToggleButton value="italic" aria-label="Italic">…</button>
  </durusu-toggle-group>
  <button durusuIconButton toolbarItem="Insert an image" aria-label="Image">…</button>
  <button durusuButton="filled">Share</button>
</durusu-toolbar>
```

- **Each button and link** in a collapsed item becomes a menu item, named by the item's value, its `aria-label`, what labels it, or its text, with a copy of its icon.
- **A toggle** (`aria-pressed`, or a checkbox or switch role) is a checkbox item, checked as it is pressed. **A radio** is a radio item. Choosing an item clicks the control, so its own handlers and bindings run, and the menu shows the new state.
- **A group** of controls, and anything a separator stood between, is a group in the menu, between separators. A separator beside a collapsed item, or left with nothing to separate, collapses too.
- **A field**, or a control that opens a pop-up of its own (`aria-haspopup`), can't sit in a menu: an item that holds one never collapses, and development warns.
- **The title** keeps its whole width, up to half the bar, before an action collapses. Past that, it ends in an ellipsis.
- **Focus** on a control as it collapses moves to the "More" button.

Where the controls left still don't fit, the bar scrolls, its scrollbar hidden, and the arrows bring each control into view.

It measures when the bar resizes, when its items or orientation change, and once the page's fonts are in. A vertical toolbar collapses nothing: a short one scrolls.

## Keyboard

| Key                         | Does                                                                               |
| --------------------------- | ---------------------------------------------------------------------------------- |
| Tab, Shift+Tab              | Into the toolbar on the control last used, the first at first; out of it.          |
| → ←, or ↓ ↑ when `vertical` | The next and previous control, round unless `wrap` is off. Mirrored right to left. |
| Home, End                   | The first and last control.                                                        |
| Space, Enter                | The control's own: a button presses, a toggle toggles, "More" opens its menu.      |

**Which controls are reached:** every control that can take focus and is shown.

- **A natively `disabled` button** can't take focus, so it is passed. To keep an unavailable action findable, give it `disabledInteractive` (or write `aria-disabled="true"` on a plain button), and say why in its description.
- **Fields** keep their own keys. In a text field, a number, a date, a range, a native select, or a `combobox`, `slider`, `spinbutton` or `textbox` role, the arrows along the toolbar, Home and End move its caret or its value. Tab leaves it, and the toolbar.
- **Shift, Ctrl, Alt or ⌘** with an arrow is never the toolbar's.
- **A toggle-button group's** buttons join the toolbar's run: the arrows move between them as between any controls, and Space presses. In a single-choice group, moving no longer chooses.
- **A widget with keys of its own**, a listbox, grid, tree, tab list or menu, keeps its own tab stop and its arrows. The toolbar steps over what is inside it.
- **A menu's trigger** opens with Enter, Space or ↓. In a `vertical` toolbar ↓ moves on: open it with Enter or Space.

It gives its stop `tabindex="0"` and every other control `-1` after every render, so a control that sets its own tab index again, as a radio group does when its choice changes, is brought back in line. A control given `-1` by its own widget, such as a combobox's clear button, is that widget's part and is left out; a radio is the exception, since `-1` is only its group's roving.

## Sticky

```html
<div class="page" style="overflow-y: auto">
  <durusu-toolbar sticky>…</durusu-toolbar>
  …
</div>
```

`sticky` sticks the bar to the top of the nearest box that scrolls it, or the page. It is flat at rest, and trades its hairline for `elevation-2` and an `outline-subtle` edge once content scrolls under it, which it hears from any scroll on the page. It sits at `z-index: 1`, over the components scrolling under it, which keep their own layers inside themselves. An app bar at `z-index: 3` or more stays over it and over every other component in the page. To stick it below an app bar, set its `top` in your own CSS.

## Size

The toolbar has no size. It is 56px tall, and holds medium controls with 8px of room above and below them.

## Configuration

```ts
providers: [provideToolbarConfig({ wrap: false }), provideToolbarLabels({ more: 'More actions' })];
```

| Option | Default | Description                  |
| ------ | ------- | ---------------------------- |
| `wrap` | `true`  | Whether the arrows go round. |

Nested providers merge over the ones above them, and a toolbar's own inputs win over both.

Words are apart, for localization: `provideToolbarLabels()` takes `more`, the name of the "More" button and its menu, `'More'` unless set.

## Theming

```scss
@use '@durusu/ui' as durusu;

.floating-bar {
  @include durusu.toolbar-overrides(
    (
      background-color: durusu.token(surface),
      border-width: 0px,
      padding-inline: 8px,
      height: 3rem
    )
  );
}
```

The mixin sets the tokens of the toolbars under the selector it is in. A name it does not know fails the build. Without Sass, set `--duc-toolbar-<name>`.

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

Stable classes: `duc-toolbar`, with `--horizontal`, `--vertical`, `--sticky` and `--stuck`; `__title`, `__item`, `__separator`, `__spacer`, `__more`.

In forced colours, the hairline and the separators are drawn in `CanvasText`.
