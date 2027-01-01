# Durusu UI — Menu

A list of actions in composable parts. `<durusu-menu>` holds the items, `[menuTriggerFor]` opens it from any element, and `menuItem` marks each `<button>` or `<a>` in it. The menu renders in an overlay only while open.

```html
<button [menuTriggerFor]="menu">Options</button>

<durusu-menu #menu aria-label="Options">
  <button menuItem (click)="rename()">
    <svg menuItemIcon>…</svg>
    Rename
    <kbd menuItemHint>F2</kbd>
  </button>
  <button menuItem [menuTriggerFor]="share">Share</button>
  <button menuItem disabled>Archive</button>
  <durusu-menu-separator />
  <button menuItem danger (click)="remove()">Delete</button>

  <durusu-menu #share aria-label="Share">
    <button menuItem (click)="email()">Email</button>
  </durusu-menu>
</durusu-menu>
```

```ts
import { Menu, MenuItem, MenuTrigger } from '@durusu/ui/menu';
// or every part at once
import { MenuModule } from '@durusu/ui/menu';
```

A menu holds actions. To choose a value, use a select or a listbox.

## `<durusu-menu>`

`exportAs: 'durusuMenu'`

| Input                            | Type                  | Default           | Notes                                                 |
| -------------------------------- | --------------------- | ----------------- | ----------------------------------------------------- |
| `position`                       | `'bottom' \| 'top'`   | config (`bottom`) | The side of the trigger it opens on. Flips to fit.    |
| `align`                          | `'start' \| 'end'`    | config (`start`)  | The trigger edge it lines up with. Mirrors under RTL. |
| `overlapTrigger`                 | `boolean`             | config (`false`)  | Lay the menu over its trigger instead of beside it.   |
| `width`                          | `'fixed' \| 'origin'` | config (`fixed`)  | How wide the menu is: see [Width](#width).            |
| `panelClass`                     | `string \| string[]`  | —                 | Classes on the overlay pane, after the config's.      |
| `aria-label` / `aria-labelledby` | `string`              | —                 | Names the menu (`role="menu"`). `aria-label` wins.    |

Outputs: `opened`, and `closed` with a `MenuCloseReason`: `'click'` (an item was chosen), `'escape'`, `'tab'`, `'arrow'` (a submenu was left with the arrow key), or `undefined` (anything else: a click outside, `close()`, a scroll). A menu closed before it finished entering emits neither.

Methods: `isOpen()`, `close()`. Property: `id`, the menu element's ID.

## Items

`menuItem` goes on a `<button>` or an `<a>`, so activation is the browser's own. A button gets `type="button"`, so it never submits a form.

| Input          | Type                                | Default    | Notes                                                                                                                                     |
| -------------- | ----------------------------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `menuItemType` | `'action' \| 'checkbox' \| 'radio'` | `'action'` | The role: `menuitem`, `menuitemcheckbox` or `menuitemradio`.                                                                              |
| `checked`      | `boolean`                           | `false`    | A checkbox or radio item's state: `aria-checked`, primary on a primary tint, and a check at the end. Ignored on an action.                |
| `keepOpen`     | `boolean`                           | by type    | Choosing it leaves the menu open. Unset, a checkbox item does, so several settings can be toggled in one visit; any other item closes it. |
| `disabled`     | `boolean`                           | `false`    | Skipped by the arrows, never chosen. A link gets `aria-disabled` and its clicks are stopped.                                              |
| `danger`       | `boolean`                           | `false`    | A destructive action, in the danger colour. Put it last, after a separator.                                                               |

Parts of an item, by attribute:

- `menuItemIcon` — a leading icon (an `<svg>` or `<img>`), muted and 20px.
- `menuItemHint` — a hint after the label, such as a keyboard shortcut, in `body-small`.
- Everything else is the label. It stays on one line and ends in an ellipsis when it is too long. Type-ahead reads the label only.

```html
<durusu-menu #view aria-label="View">
  <button menuItem menuItemType="checkbox" [checked]="grid()" (click)="grid.set(!grid())">
    Show grid
  </button>
  <durusu-menu-separator />
  <durusu-menu-group label="Sort by">
    @for (key of keys; track key) {
      <button menuItem menuItemType="radio" [checked]="sort() === key" (click)="sort.set(key)">
        {{ key }}
      </button>
    }
  </durusu-menu-group>
</durusu-menu>
```

**Separators.** `<durusu-menu-separator />` is a `role="separator"` hairline across the panel, edge to edge, with the rows above and below it 4px from the line. The arrows pass over it. A separator first or last in the menu, or right after another, is not drawn, so a list built with `@if` needs no guard around its separators.

**Groups.** `<durusu-menu-group label="…">` is a `role="group"` named by the heading it draws. Put a radio set in one, so a screen reader says which choice its items belong to. The arrows run through groups as if they were not there. Without `label`, name the group with `aria-label`.

**Submenus.** An item that is also a `[menuTriggerFor]` opens a submenu. It gains a chevron, opens on hover or click without closing its menu, and is entered with <kbd>→</kbd> and left with <kbd>←</kbd> (mirrored under RTL). Choosing an item in a submenu closes the whole chain, and so does any close of the menu it sits in. A menu on its way out opens no submenu. The design system allows at most two levels of submenu; a deeper one warns in development.

## Triggers

`[menuTriggerFor]` (`exportAs: 'menuTrigger'`):

| Input                              | Type          | Default             | Notes                                                                                      |
| ---------------------------------- | ------------- | ------------------- | ------------------------------------------------------------------------------------------ |
| `menuTriggerFor`                   | menu          | required            | One menu may serve many triggers. The last opener has it.                                  |
| `menuData`                         | `unknown`     | —                   | Context for lazy content.                                                                  |
| `menuOrigin`                       | `HTMLElement` | the trigger         | The element the menu hangs from: it lines up with its edges and is never narrower than it. |
| `menuDisabled`                     | `boolean`     | `false`             | Ignores clicks and keys, and closes an open menu.                                          |
| `menuOpenOnHover`                  | `boolean`     | `false`             | Open on hover. The pointer can travel into the menu.                                       |
| `menuOpenDelay` / `menuCloseDelay` | `number`      | config (200/200 ms) | Hover timings.                                                                             |

`[(menuOpen)]` is two-way: whether the menu is open. An open it refuses, as while disabled, sets it back to `false`.

Outputs: `menuOpened` once the menu has entered, `menuClosed(reason)` once it has left. They pair up: a menu closed before it finished entering emits neither. Methods: `open()`, `close()`, `toggle()`, `isOpen()`. The trigger carries `aria-haspopup="menu"`, `aria-expanded`, and `aria-controls` while open.

To open a menu at the pointer on a right click, use a [context menu](../context-menu/CONTEXT_MENU.md). For a row of menus that stays on screen, use a [menubar](../menubar/MENUBAR.md). Both hold the items described here.

## Lazy content

```html
<durusu-menu #rowMenu aria-label="Row">
  <ng-template menuContent let-row>
    <button menuItem (click)="rename(row)">Rename {{ row.name }}</button>
  </ng-template>
</durusu-menu>

<button [menuTriggerFor]="rowMenu" [menuData]="row">⋯</button>
```

The template renders at each open with `menuData` as `$implicit` (its keys also bind by name, `let-x="key"`) and is destroyed on close: one definition serves every row, and a closed menu costs nothing.

## Keyboard

From the trigger, <kbd>Enter</kbd>, <kbd>Space</kbd> and <kbd>↓</kbd> open on the first item, <kbd>↑</kbd> on the last. In the menu, <kbd>↑</kbd>/<kbd>↓</kbd> move and wrap, skipping disabled items; <kbd>Home</kbd>/<kbd>End</kbd> go to the ends; typing finds an item by its label. <kbd>Esc</kbd> closes and returns focus to the trigger; <kbd>Tab</kbd> closes the menu and moves on from the trigger. A menu opened by hover leaves focus where it was, and answers the keys pressed on its trigger; with focus elsewhere, as in a text field, only <kbd>Esc</kbd> is the menu's. Holding
<kbd>Enter</kbd> or <kbd>Space</kbd> opens, closes or chooses once. A key the consumer has already handled (`preventDefault()`) is left alone.

The menu holds focus, so the keyboard's item shows as a state layer at `opacity-hover`, with no ring.

## Behavior

A menu is open from one trigger at a time; opening it from another moves it. Clicking outside closes it, leaving focus where the click put it. A click on a hover trigger keeps the menu its hover opened and moves focus in; the next click closes it. Binding the trigger to another menu closes the open one. A trigger whose element is `disabled` or `aria-disabled` opens nothing. An item that turns disabled under focus hands it to the menu, and the arrows carry on from there. Closing by a key or a choice returns focus to the trigger, and any other close does so only when focus would otherwise be stranded in the leaving menu.

### Width

A `fixed` menu, the default, is the `width` token wide, never under `min-width`, and never narrower than its trigger. An `origin` menu is as wide as the element it hangs from, its `menuOrigin` or else its trigger, and wider only when an item needs the room, up to the room the viewport leaves. Either keeps up as its trigger's width changes while it is open.

```html
<div #bar class="search-bar">
  <input aria-label="Search" />
  <button aria-label="Search options" [menuTriggerFor]="options" [menuOrigin]="bar">…</button>
</div>
<durusu-menu #options width="origin" aria-label="Search options">…</durusu-menu>
```

A split button makes its menu `origin` wide, hung from the whole split button.

The menu is never narrower than its trigger. It follows its trigger on scroll and closes once the trigger scrolls out of view. Too tall for the room on either side, it shrinks beside its trigger and scrolls. A leaving menu lets the pointer through, so a click lands on what it uncovers.

It enters with a fade and a 4px rise from its trigger, and leaves with a fade. With motion reduced, it fades without the rise; with motion disabled, it appears and leaves at once.

## Configuration

`provideMenuConfig()` sets these for its injector and below; a menu's inputs win over config:

| Option                     | Default  |                                                                   |
| -------------------------- | -------- | ----------------------------------------------------------------- |
| `position`                 | `bottom` | The side of the trigger.                                          |
| `align`                    | `start`  | The trigger edge, so the menu's text lines up with the trigger's. |
| `overlapTrigger`           | `false`  |                                                                   |
| `width`                    | `fixed`  | The `width` token; `origin` matches the origin.                   |
| `viewportMargin`           | `8`      | Least distance from the viewport's edge, in px.                   |
| `openDelay` / `closeDelay` | `200`    | Hover triggers, in ms.                                            |
| `restoreFocus`             | `true`   | Return focus to the trigger on close.                             |
| `panelClass`               | `[]`     | Classes on every menu's overlay pane.                             |

The gap between a menu and its trigger is the `offset` token, not a setting.

## Ripple

While the app's ripples are on, a pressed item ripples across its row. They are off by default; see [RIPPLE.md](../ripple/RIPPLE.md). A disabled item does not ripple. While they are on, the ripple is the press: the part keeps its hover tint rather than darkening as a whole.

## Theming

The menu renders in a body-level overlay, outside any consumer scope, so it is themed at the root or through a pane class. The overlay pane carries only the overlay's classes and your `panelClass`; the menu's own classes are on its children:

```css
.compact-menu {
  --duc-menu-item-height: 2rem;
  --duc-menu-item-padding-block: 4px;
}
```

or through `menu-overrides()` from `@durusu/ui`, which fails the build on an unknown name:

```scss
@use '@durusu/ui' as durusu;

:root {
  @include durusu.menu-overrides(
    (
      offset: 8px
    )
  );
}
```

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

The values are the design system's menu spec. The panel is a small overlay: `surface-overlay`, with a 1px `outline-subtle` hairline over a subtle `elevation-2`, `radius-xl` corners, 4px padding, `14rem` wide and never under `12rem` (a `fixed` menu), 2px from its trigger.

An item is drawn as an option is, so a menu and a list of choices read as one family: `2.25rem` high, the height of a medium control, 8px inline padding, an 8px gap, `body-medium` on `on-surface`, and a `radius-lg` corner, concentric with the panel's. Its state layer is the item's own text colour at `opacity-hover` (hover and focus) or `opacity-press`, so a danger item's layer takes the danger colour and a dark menu's turns light. A checked item is a chosen option: primary on a primary tint at `opacity-hover`, which the layer stacks on, and a check at the end. A disabled item is `on-surface` at `opacity-disabled-content`, with no layer.

Group labels are `label-small` in `on-surface-muted`; separators are `outline-subtle`, with the rows on either side 4px from the line, as they are from the panel's edge.
