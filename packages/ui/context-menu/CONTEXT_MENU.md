# Durusu UI — Context menu

The actions for an area of the page, at the pointer. `<durusu-context-menu>` holds the items and `[contextMenuTriggerFor]` opens it from the area, in place of the browser's own context menu: on a right click, a long press, or the context-menu key. Its items are the [menu](../menu/MENU.md)'s.

```html
<div class="canvas" [contextMenuTriggerFor]="menu">…</div>

<durusu-context-menu #menu aria-label="Canvas">
  <button menuItem (click)="paste()">
    Paste
    <kbd menuItemHint>Ctrl V</kbd>
  </button>
  <button menuItem [menuTriggerFor]="arrange">Arrange</button>
  <durusu-menu-separator />
  <button menuItem danger (click)="clear()">Clear</button>

  <durusu-menu #arrange aria-label="Arrange">
    <button menuItem (click)="toFront()">Bring to front</button>
  </durusu-menu>
</durusu-context-menu>
```

```ts
import { ContextMenu, ContextMenuTrigger } from '@durusu/ui/context-menu';
import { MenuItem } from '@durusu/ui/menu';
// or the context menu with every menu part at once
import { ContextMenuModule } from '@durusu/ui/context-menu';
```

A right click is easy to miss, and a touch screen has only the long press. Keep every action of a context menu reachable another way, such as a button on the row.

## `<durusu-context-menu>`

`exportAs: 'durusuContextMenu'`

| Input                            | Type                 | Default | Notes                                              |
| -------------------------------- | -------------------- | ------- | -------------------------------------------------- |
| `panelClass`                     | `string \| string[]` | —       | Classes on the overlay pane, after the config's.   |
| `aria-label` / `aria-labelledby` | `string`             | —       | Names the menu (`role="menu"`). `aria-label` wins. |

Outputs: `opened`, and `closed` with a `MenuCloseReason`. Methods: `isOpen()`, `close()`. Property: `id`, the menu element's ID.

It opens below and after the pointer, flips where there is no room, and keeps no gap from the pointer, so it has no `position`, `align`, `overlapTrigger` or `width`.

## Items

Everything a menu holds goes in a context menu, from `@durusu/ui/menu`: `menuItem` with its `menuItemType`, `checked`, `disabled`, `danger` and `keepOpen`, `menuItemIcon` and `menuItemHint`, `<durusu-menu-separator>` and `<durusu-menu-group>`. An item with `[menuTriggerFor]` opens a `<durusu-menu>` beside it as a submenu.

## Trigger

`[contextMenuTriggerFor]` (`exportAs: 'contextMenuTrigger'`):

| Input                   | Type      | Default  | Notes                                                               |
| ----------------------- | --------- | -------- | ------------------------------------------------------------------- |
| `contextMenuTriggerFor` | menu      | required | A `<durusu-context-menu>`, or a `<durusu-menu>` a button opens too. |
| `contextMenuData`       | `unknown` | —        | Context for lazy content.                                           |
| `contextMenuDisabled`   | `boolean` | `false`  | Leaves the browser's own menu, and closes an open menu.             |

Outputs: `contextMenuOpened` once the menu has entered, `contextMenuClosed(reason)` once it has left. Methods: `close()`, `isOpen()`.

A second right click while the menu is open moves it to the new point. The area gets no ARIA attributes: a context menu is not announced, which is one more reason to offer its actions elsewhere too.

### One menu for a button and a right click

`[contextMenuTriggerFor]` also takes a `<durusu-menu>`, so the menu behind a row's button serves the row's right click as well:

```html
<li [contextMenuTriggerFor]="actions" [contextMenuData]="row">
  {{ row.name }}
  <button aria-label="Actions" [menuTriggerFor]="actions" [menuData]="row">⋯</button>
</li>

<durusu-menu #actions aria-label="Row actions">
  <ng-template menuContent let-row>
    <button menuItem (click)="rename(row)">Rename {{ row.name }}</button>
  </ng-template>
</durusu-menu>
```

## Lazy content

An `ng-template menuContent` renders at each open with `contextMenuData` as `$implicit` (its keys also bind by name, `let-x="key"`) and is destroyed on close. One context menu serves every row of a list.

## Keyboard

The context-menu key and <kbd>Shift</kbd>+<kbd>F10</kbd> open the menu on its first item, with the keyboard position showing. In the menu the keys are the menu's: <kbd>↑</kbd>/<kbd>↓</kbd> move and wrap, <kbd>Home</kbd>/<kbd>End</kbd> go to the ends, typing finds an item, <kbd>→</kbd> enters a submenu and <kbd>←</kbd> leaves it, and <kbd>Esc</kbd> closes and returns focus to the area when it can take focus.

## Behavior

The menu closes on a choice, a click outside, <kbd>Esc</kbd>, <kbd>Tab</kbd>, and on scroll, as native context menus do: a menu pinned to a point would drift from what it was opened on. A scroll returns focus to the area when it can take focus.

## Configuration and theming

A context menu is drawn as a menu. `provideMenuConfig()` sets its `viewportMargin`, `restoreFocus` and `panelClass`, and `menu-overrides()` themes it. To theme context menus apart from other menus, give them a `panelClass` and scope the overrides to it.
