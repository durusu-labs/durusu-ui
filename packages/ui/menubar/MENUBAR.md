# Durusu UI — Menubar

A row of menus that stays on screen, as the File, Edit and View of a desktop app. `<durusu-menubar>` holds the items, `menubarItem` marks each `<button>` or `<a>` in it, and an item opens a [menu](../menu/MENU.md) with `[menuTriggerFor]`.

```html
<durusu-menubar aria-label="Document">
  <button menubarItem [menuTriggerFor]="file">File</button>
  <button menubarItem [menuTriggerFor]="edit">Edit</button>
  <a menubarItem href="/help">Help</a>

  <durusu-menu #file aria-label="File">
    <button menuItem (click)="create()">New</button>
    <button menuItem [menuTriggerFor]="recent">Open recent</button>
    <durusu-menu #recent aria-label="Open recent">…</durusu-menu>
  </durusu-menu>
  <durusu-menu #edit aria-label="Edit">
    <button menuItem (click)="undo()">Undo</button>
  </durusu-menu>
</durusu-menubar>
```

```ts
import { Menubar, MenubarItem } from '@durusu/ui/menubar';
import { Menu, MenuItem, MenuTrigger } from '@durusu/ui/menu';
// or the menubar with every menu part at once
import { MenubarModule } from '@durusu/ui/menubar';
```

A menubar suits an app with many commands that people come to know by place. For a few actions, use buttons in a toolbar; for the pages of a site, use links in a `<nav>`.

## `<durusu-menubar>`

`exportAs: 'durusuMenubar'`

The element is the `role="menubar"`. Name it with `aria-label` or `aria-labelledby`.

Method: `close()` closes the open menu.

The menus may be written inside the bar, beside their items, or anywhere else in the template. A menu written in the bar takes no room in it.

## Items

`menubarItem` goes on a `<button>` or an `<a>` (`exportAs: 'menubarItem'`). A button gets `type="button"`, so it never submits a form. Each item is a `role="menuitem"`.

| Input      | Type      | Default | Notes                                                                                        |
| ---------- | --------- | ------- | -------------------------------------------------------------------------------------------- |
| `disabled` | `boolean` | `false` | Skipped by the arrows, never opened. A link gets `aria-disabled` and its clicks are stopped. |

Method: `focus(origin)`.

An item with `[menuTriggerFor]` opens its menu, and takes the trigger's inputs and outputs, such as `menuData` and `menuOpened`. An item without one is a plain action or link. An icon (an `<svg>`, an `<img>` or a `<durusu-icon>`) before the label is sized to 20px.

## Keyboard

The bar is one tab stop: <kbd>Tab</kbd> reaches the item last focused, or the first one. The focused item takes the state layer and the focus ring.

| Key                                              | On the bar                                    | In a menu                                                        |
| ------------------------------------------------ | --------------------------------------------- | ---------------------------------------------------------------- |
| <kbd>→</kbd> / <kbd>←</kbd>                      | Next and previous item, wrapping at the ends. | Into and out of a submenu; otherwise the next and previous menu. |
| <kbd>↓</kbd>, <kbd>Enter</kbd>, <kbd>Space</kbd> | Open the menu on its first item.              | The menu's own.                                                  |
| <kbd>↑</kbd>                                     | Open the menu on its last item.               | The menu's own.                                                  |
| <kbd>Home</kbd> / <kbd>End</kbd>                 | First and last item.                          | First and last item of the menu.                                 |
| A character                                      | The next item whose label starts with it.     | The same, among the menu's items.                                |
| <kbd>Esc</kbd>                                   | —                                             | Closes the menu and returns focus to its item on the bar.        |

The sideways arrows mirror under RTL, and skip disabled items. Moving from one menu to the next closes the first and opens the second on its first item. An item with no menu takes focus and opens nothing.

## Pointer

A click opens an item's menu, and a second click closes it. A click on another item closes the open menu and opens that item's. Hovering never opens a menu, whether one is open or not, so the bar answers the pointer one way.

## In a narrow place

The items wrap onto a second row.

## Theming

`menubar-overrides()` themes the bar and its items; its tokens are in [TOKENS.md](./TOKENS.md). The menus take `menu-overrides()`.

The bar is a hairlined surface with 4px of inset round 32px items. To sit flush in an app's header, drop the surface:

```scss
.app-header {
  @include durusu.menubar-overrides(
    (
      padding: 0px,
      border-width: 0px,
      background-color: transparent
    )
  );
}
```

The item under the pointer, at the keyboard position, or with its menu open shows a state layer at `opacity-hover`, with no ring. Forced colours draw an outline instead.
