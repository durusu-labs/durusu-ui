# Durusu UI — Sidebar

`@durusu/ui/sidebar`: an app's side navigation. A header, the pages, groups of pages and submenus, and a footer. It sits beside the page and collapses to a rail of icons. On a phone, the same navigation goes in a drawer (`@durusu/ui/drawer`). It can float as a card, sit beside a raised page, slide away entirely, open over the page on hover, and share the layout with a second sidebar.

```html
<durusu-sidebar-layout>
    <durusu-sidebar>
        <div sidebarHeader>
            <img src="logo.svg" alt="" width="32" height="32" />
            <span sidebarText>Kahawa Roasters</span>
        </div>

        <a sidebarItem routerLink="/inbox" routerLinkActive #inbox="routerLinkActive"
           [active]="inbox.isActive">
            <durusu-icon sidebarItemIcon name="inbox" />
            Inbox
            <durusu-badge sidebarItemMeta>12</durusu-badge>
        </a>

        <durusu-sidebar-group label="Workspace">
            <durusu-sidebar-submenu label="Projects">
                <durusu-icon sidebarItemIcon name="folder" />
                <a sidebarItem routerLink="/projects/atlas" …>Atlas</a>
                <a sidebarItem routerLink="/projects/meridian" …>Meridian</a>
            </durusu-sidebar-submenu>
        </durusu-sidebar-group>

        <div sidebarFooter>…</div>
        <button sidebarRail></button>
    </durusu-sidebar>

    <main>
        <button durusuIconButton sidebarTriggerFor aria-label="Toggle navigation">
            <durusu-icon name="menu" />
        </button>
        …
    </main>
</durusu-sidebar-layout>
```

```ts
import { SidebarModule } from '@durusu/ui/sidebar';
```

## When to use

| For                                                            | Use          |
| -------------------------------------------------------------- | ------------ |
| The pages of an app, always at hand                            | a sidebar    |
| A few views of one subject, side by side                       | tabs         |
| Where the page you are on sits in a hierarchy                  | a breadcrumb |
| A task that keeps the page in view: filters, details, settings | a drawer     |
| The sections of one long page                                  | a scrollspy  |

## Anatomy

1. **The sidebar**: a surface at the viewport's height with a hairline towards the page.
2. **Header** (`sidebarHeader`): a logo and the product's name, a workspace switcher. It stays put while the navigation scrolls.
3. **Navigation**: a `nav` landmark that scrolls under a thin native scrollbar. On a screen too short for a few items, the sidebar scrolls as a whole. The items end as far from the scrollbar as it is from the edge.
4. **Item** (`sidebarItem`): a link or a button with an icon, a label and an end.
5. **Row** (`sidebarRow`): an item with actions beside it, such as rename and delete.
6. **Group** (`<durusu-sidebar-group>`): items under a small heading.
7. **Submenu** (`<durusu-sidebar-submenu>`): an item that opens to the items under it, beside a guide line.
8. **Footer** (`sidebarFooter`): the signed-in user, help. It stays put over a hairline.
9. **Rail handle** (`sidebarRail`): a thin strip along the edge towards the page that collapses and expands the sidebar when clicked.

## On a phone

Navigation over the page is the drawer's: the sidebar is always in the layout. On a phone, put a sidebar in a `<durusu-drawer>`, and switch between the two at a media query of your own. In a drawer's content the sidebar fills the drawer and drops its padding, never collapses, and closes the drawer as an item is chosen (the config's `closeOnNavigation`), unless the click opens it in another tab. The drawer gives the scrim, Escape, the focus handling and the motion.

Write the navigation once, as a component of your own, so that both show the same items: a component's items find the sidebar they are shown in.

```html
@if (phone()) {
    <button durusuIconButton [drawerTriggerFor]="menu" aria-label="Open navigation">…</button>
} @else {
    <durusu-sidebar>
        <div sidebarHeader>…</div>
        <app-nav />
    </durusu-sidebar>
}

<durusu-drawer #menu position="start" [showCloseButton]="false" aria-label="Main">
    <ng-template>
        <div drawerContent flush>
            <durusu-sidebar>
                <div sidebarHeader>…</div>
                <app-nav />
            </durusu-sidebar>
        </div>
    </ng-template>
</durusu-drawer>
```

```ts
private readonly _phoneQuery = matchMedia('(max-width: 959.98px)');
protected readonly phone = signal(this._phoneQuery.matches);

constructor() {
  const update = (event: MediaQueryListEvent) => this.phone.set(event.matches);
  this._phoneQuery.addEventListener('change', update);
  inject(DestroyRef).onDestroy(() => this._phoneQuery.removeEventListener('change', update));
}
```

## Collapsing

`collapsible` says what a collapsed inline sidebar becomes.

| `collapsible` | Collapsed                                                                                 |
| ------------- | ----------------------------------------------------------------------------------------- |
| `icon`        | A rail of icons (below).                                                                  |
| `offcanvas`   | Nothing: it slides out past its edge and the page takes its room. Inert while it is away. |
| `none`        | It never collapses: the trigger, the rail handle and the shortcut do nothing.             |

## Variants

| `variant`  | What it is                                                                                                          |
| ---------- | ------------------------------------------------------------------------------------------------------------------- |
| `sidebar`  | Flush with the viewport's edge, with a hairline towards the page.                                                   |
| `floating` | A card inset from the edges, with a radius, a shadow and an `outline-subtle` edge.                                  |
| `inset`    | Flush and edgeless on a subtle ground, with the page beside it raised as a rounded card. The layout draws the page. |

## The rail

Collapsed, an inline sidebar is a rail of icons, as wide as its padding, an item's padding and an icon. The icons stay exactly where they were, so nothing jumps as it collapses; the width animates, and the page beside it follows.

- Labels fade out. Each stays its item's name, and shows in a tooltip on hover and on keyboard focus, on the side of the page.
- An item's end (`sidebarItemMeta`) is hidden, and a dot on its icon says there is something to see.
- A group's label gives way to a hairline in the same room. A collapsed group's items show, as the label that would open them is gone.
- Submenus are drawn closed. A submenu's button expands the sidebar and opens it. It takes the current page's tint while the current page is inside it.
- `sidebarText` in the header and the footer fades out. Keep what comes before it, such as a logo or an avatar, within the icon's column (2.5rem), so that it stays in view.

Give every top-level item an icon: it is all that the rail shows.

### Open on hover

With `openOnHover`, resting the pointer on the rail for `openDelay` (150ms), or moving keyboard focus into it, opens it over the page at its full width, with a shadow. The page does not move. It closes `closeDelay` (300ms) after the pointer and focus leave, and at once with Escape. A touch does not open it. `peeking` says whether it is open this way; it is still `collapsed`.

## API

### `<durusu-sidebar>`

`Sidebar`, exported as `durusuSidebar`.

| Input         | Type                                               | Default           | Description                                                                                          |
| ------------- | -------------------------------------------------- | ----------------- | ---------------------------------------------------------------------------------------------------- |
| `position`    | `SidebarPosition` (`start`, `end`)                 | the config's      | Side of the layout. Mirrors in right-to-left.                                                        |
| `collapsible` | `SidebarCollapsible` (`icon`, `offcanvas`, `none`) | the config's      | What it becomes collapsed. An unknown value is dropped, with a warning while you develop.            |
| `variant`     | `SidebarVariant` (`sidebar`, `floating`, `inset`)  | the config's      | How it is drawn. An unknown value is dropped, with a warning while you develop.                      |
| `width`       | `string`                                           | the `width` token | Its expanded width, as a CSS length, such as `'18rem'`.                                              |
| `collapsed`   | `boolean`                                          | `false`           | Whether it is collapsed, inline. The attribute alone collapses it; bind `[(collapsed)]` for two-way. |
| `openOnHover` | `boolean`                                          | the config's      | Whether the rail opens over the page on hover and on keyboard focus.                                 |
| `aria-label`  | `string`                                           | the config's      | Name of the navigation. It is not set on the element itself.                                         |

| Output            | Type      | Description                                                    |
| ----------------- | --------- | -------------------------------------------------------------- |
| `collapsedChange` | `boolean` | It collapsed to a rail or expanded, by a trigger or a submenu. |

| Member                   | Type              | Description                                                       |
| ------------------------ | ----------------- | ----------------------------------------------------------------- |
| `collapsed`              | `Signal<boolean>` | Whether it is collapsed.                                          |
| `expanded`               | `Signal<boolean>` | Whether it is in full view: not collapsed, or collapsing `none`.  |
| `peeking`                | `Signal<boolean>` | Whether a collapsed rail is open over the page on hover or focus. |
| `navId`                  | `string`          | ID of the navigation.                                             |
| `collapse()`, `expand()` |                   | Collapses it to a rail, or expands it.                            |
| `toggle()`               |                   | Collapses or expands it, unless `collapsible` is `none`.          |

It carries `data-state` (`expanded`, `collapsed`), `data-collapsible` and `data-variant`.

### `<durusu-sidebar-layout>`

`SidebarLayout`, exported as `durusuSidebarLayout`. Puts its sidebars on their sides and the rest of the page between them, taking the room left. The sidebars are held in view as the page scrolls: the page scrolls as a whole, so the browser's own scrolling, find in page and scroll restoration work as anywhere. It reads each side from the sidebar's `position`.

It takes several sidebars: one on each side, such as the navigation and a chat panel, or two on one side, such as an icon bar beside a list. They come first in the order they are written; an `end` sidebar goes after the page. When an inline sidebar is `inset`, it raises the page.

| Member     | Type                         | Description             |
| ---------- | ---------------------------- | ----------------------- |
| `sidebars` | `Signal<readonly Sidebar[]>` | Its sidebars, in order. |

```html
<durusu-sidebar-layout>
    <durusu-sidebar>…</durusu-sidebar>
    <main>…</main>
    <durusu-sidebar position="end" collapsible="offcanvas" aria-label="Chat">…</durusu-sidebar>
</durusu-sidebar-layout>
```

### `a[sidebarItem]`, `button[sidebarItem]`

`SidebarItem`, exported as `sidebarItem`. The link or the button itself, so it keeps its native behaviour, and the router's.

| Input      | Type      | Default | Description                                                                                        |
| ---------- | --------- | ------- | -------------------------------------------------------------------------------------------------- |
| `active`   | `boolean` | `false` | The page you are on: `aria-current="page"` (`"true"` on a button), primary over a primary tint.    |
| `disabled` | `boolean` | `false` | Can't be chosen: `aria-disabled`, out of the tab order, and its click is stopped before any other. |

| Method    | Description              |
| --------- | ------------------------ |
| `focus()` | Moves focus to the item. |

Bind `active` to the router's `routerLinkActive`, or set it yourself. Inside it, project:

| Part              | Description                                                                                 |
| ----------------- | ------------------------------------------------------------------------------------------- |
| `sidebarItemIcon` | The icon, at the start: 20px, muted, primary when active. Hidden from assistive technology. |
| The text          | The label. It ends in an ellipsis rather than wrapping.                                     |
| `sidebarItemMeta` | The end: a count, a badge, a shortcut.                                                      |

### `[sidebarRow]`, `button[sidebarItemAction]`

A row holds one item and the small icon buttons that act on it, which sit over its end. They are siblings of the item, not inside it, so each is its own button in the tab order.

```html
<div sidebarRow>
    <a sidebarItem routerLink="/chats/42">Roast profiles</a>
    <button sidebarItemAction showOnHover aria-label="Delete chat">
        <durusu-icon name="delete" />
    </button>
</div>
```

| Input         | Type      | Default | Description                                                                                                 |
| ------------- | --------- | ------- | ----------------------------------------------------------------------------------------------------------- |
| `showOnHover` | `boolean` | `false` | Shown only while the row is hovered or holds focus. Always shown where there is no hover, such as on touch. |

The item leaves room at its end for the action. Name each action: it is your button. In the rail, actions are hidden.

### `<durusu-sidebar-submenu>`

`SidebarSubmenu`, exported as `durusuSidebarSubmenu`. A button that opens to the items it holds, which may be submenus too. Each level steps in by an icon and a gap, so a child's label lines up with its parent's.

| Input      | Type      | Default | Description                                                                        |
| ---------- | --------- | ------- | ---------------------------------------------------------------------------------- |
| `label`    | `string`  | `''`    | The button's text and name. Empty, a warning while you develop.                    |
| `expanded` | `boolean` | `false` | Whether it is open. The attribute alone opens it; bind `[(expanded)]` for two-way. |
| `disabled` | `boolean` | `false` | Its button can't open or close it.                                                 |

| Output           | Type      | Description          |
| ---------------- | --------- | -------------------- |
| `expandedChange` | `boolean` | It opened or closed. |

| Member                                     | Type              | Description                                |
| ------------------------------------------ | ----------------- | ------------------------------------------ |
| `expanded`                                 | `Signal<boolean>` | Whether it is open.                        |
| `active`                                   | `Signal<boolean>` | Whether the current page is inside it.     |
| `open()`, `close()`, `toggle()`, `focus()` |                   | As its button would; `focus()` focuses it. |

Project its icon with `sidebarItemIcon` and its end with `sidebarItemMeta`, as an item's. It opens by itself when an item inside becomes active, unless the config says otherwise. Closed, its items are inert, and hidden `until-found`, so find in page opens it.

### `<durusu-sidebar-group>`

`SidebarGroup`, exported as `durusuSidebarGroup`.

| Input         | Type      | Default | Description                                                                                |
| ------------- | --------- | ------- | ------------------------------------------------------------------------------------------ |
| `label`       | `string`  | `''`    | The heading. With one, the items are a `group` it names; without, they are only set apart. |
| `collapsible` | `boolean` | `false` | Whether the heading is a button that shows and hides the items.                            |
| `expanded`    | `boolean` | `true`  | Whether a collapsible group shows its items. Bind `[(expanded)]` for two-way.              |

| Output           | Type      | Description                 |
| ---------------- | --------- | --------------------------- |
| `expandedChange` | `boolean` | It showed or hid its items. |

`expanded` and `active` are signals, and `toggle()` shows or hides the items. In the rail a group's items always show. Put a `button[sidebarGroupAction]` inside it, such as an add button, and it sits at the end of the heading; it is hidden in the rail.

```html
<durusu-sidebar-group label="Projects">
    <button sidebarGroupAction aria-label="New project"><durusu-icon name="add" /></button>
    …
</durusu-sidebar-group>
```

### `[sidebarTriggerFor]`

`SidebarTrigger`, exported as `sidebarTrigger`. The button that shows and hides a sidebar: inline, it collapses it, to a rail or out of the layout, and expands it. On a phone, the drawer's own trigger opens the drawer that holds it.

```html
<button durusuIconButton [sidebarTriggerFor]="nav" aria-label="Toggle navigation">…</button>
```

Bind the sidebar, or leave it empty inside the sidebar or its layout, which it then finds (the layout's first sidebar). Without either, it warns while you develop. It sets `aria-expanded` from the sidebar's `expanded`, and `aria-controls` to the navigation, and carries `data-state="expanded"` or `"collapsed"`. Name it yourself: it is your button.

### Parts

| Selector                     | Class                | Description                                                                                                                                                                                                                  |
| ---------------------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `[sidebarHeader]`            | `SidebarHeader`      | The header, above the navigation.                                                                                                                                                                                            |
| `[sidebarFooter]`            | `SidebarFooter`      | The footer, below the navigation, over a hairline.                                                                                                                                                                           |
| `[sidebarText]`              | `SidebarText`        | Text in the header or the footer that fades out in the rail.                                                                                                                                                                 |
| `[sidebarItemIcon]`          | `SidebarItemIcon`    | An item's or a submenu's icon.                                                                                                                                                                                               |
| `[sidebarItemMeta]`          | `SidebarItemMeta`    | An item's or a submenu's end.                                                                                                                                                                                                |
| `[sidebarRow]`               | `SidebarRow`         | An item with its actions.                                                                                                                                                                                                    |
| `button[sidebarItemAction]`  | `SidebarItemAction`  | An action on an item, inside a row.                                                                                                                                                                                          |
| `button[sidebarGroupAction]` | `SidebarGroupAction` | An action at the end of a group's heading.                                                                                                                                                                                   |
| `button[sidebarRail]`        | `SidebarRail`        | The rail handle: a strip along the edge towards the page that collapses and expands the sidebar. Out of the tab order, as the trigger does the same from the keyboard. Named by the config's `railLabel` unless you name it. |

`SidebarModule` exports them all. Types: `SidebarPosition`, `SidebarState`, `SidebarCollapsible`, `SidebarVariant`, `SidebarConfig`.

## Keyboard

| Key                              | Does                                                                                                        |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Tab                              | Moves through the items, as through any links.                                                              |
| Down arrow, Up arrow             | Moves to the next or previous item in view, skipping closed submenus and disabled items. Stops at the ends. |
| Home, End                        | Moves to the first or last item in view.                                                                    |
| Escape                           | Closes a rail that is open over the page.                                                                   |
| Enter, Space                     | Follows a link, or opens or closes a submenu or a group.                                                    |
| Ctrl or Command + the `shortcut` | Toggles the sidebar, when the config sets a `shortcut`.                                                     |

From an item's action, the arrows move on from its item. A control of your own in the navigation, such as a search box, keeps its keys.

## Accessibility

- The navigation is a `nav` landmark named by `aria-label`, `'Main'` by default. Give a second sidebar its own name. In a drawer, the drawer is the dialog: name it too, and it moves focus into the navigation, keeps it there and returns it to its trigger.
- Collapsed `offcanvas`, the sidebar is inert, so nothing hidden can take focus. Focus inside it goes to a trigger outside it, so keep one there.
- The current page is `aria-current="page"`. A disabled item is `aria-disabled` and out of the tab order.
- A submenu's button and a collapsible group's heading are `aria-expanded` buttons that `aria-controls` their items, which are a `group` labelled by them.
- In the rail the label stays the item's name. The tooltip that shows it is hidden from assistive technology, so nothing is read twice.
- Focus is a primary ring inside the item, so neighbours never cover it. Under forced colours the current page is outlined in `Highlight`.
- Every motion follows the system's durations, which reduced motion caps.

## Configuration

```ts
providers: [provideSidebarConfig({ label: 'Workspace', shortcut: 'b' })];
```

| Option              | Type                 | Default            | Description                                                                                    |
| ------------------- | -------------------- | ------------------ | ---------------------------------------------------------------------------------------------- |
| `position`          | `SidebarPosition`    | `'start'`          | Side of a sidebar with no `position`.                                                          |
| `collapsible`       | `SidebarCollapsible` | `'icon'`           | What a sidebar with no `collapsible` becomes collapsed.                                        |
| `variant`           | `SidebarVariant`     | `'sidebar'`        | How a sidebar with no `variant` is drawn.                                                      |
| `openOnHover`       | `boolean`            | `false`            | Whether rails open over the page on hover and focus.                                           |
| `openDelay`         | `number`             | `150`              | Milliseconds the pointer rests on a rail before it opens.                                      |
| `closeDelay`        | `number`             | `300`              | Milliseconds after the pointer leaves before it closes.                                        |
| `shortcut`          | `string \| null`     | `null`             | Key that, with Ctrl (Command on a Mac), toggles every sidebar under the config, such as `'b'`. |
| `railLabel`         | `string`             | `'Toggle sidebar'` | Name of a `sidebarRail` with none of its own.                                                  |
| `label`             | `string`             | `'Main'`           | Name of a navigation with no `aria-label`.                                                     |
| `closeOnNavigation` | `boolean`            | `true`             | Whether choosing an item closes the drawer a sidebar is in.                                    |
| `expandActive`      | `boolean`            | `true`             | Whether a submenu or group opens when an item inside becomes active.                           |
| `railTooltips`      | `boolean`            | `true`             | Whether the rail shows labels in tooltips.                                                     |

Nested providers merge over the ones above, and a sidebar's inputs win over both.

## Sizes

| Part        | Size                                         |
| ----------- | -------------------------------------------- |
| Width       | 16rem, or `width`; in a drawer, the drawer's |
| Rail        | 65px: padding, item padding, icon, edge      |
| Item        | 32px (2rem)                                  |
| Group label | the item's height                            |
| Icon        | 20px                                         |
| Padding     | 12px                                         |
| Item action | 1.75rem, 16px icon                           |

The sidebar has no `size`: its parts follow the navigation archetype.

## Ripple

While the app's ripples are on, a pressed item ripples across its row. They are off by default; see [RIPPLE.md](../ripple/RIPPLE.md). A disabled item does not ripple. While they are on, the ripple is the press: the part keeps its hover tint rather than darkening as a whole.

## Tokens

Theme them with `sidebar-overrides()`, on `:root` or a class. A drawer renders at the end of the page, outside the sidebar's ancestors, so give a sidebar in a drawer the themed class itself. In a drawer, the surface is the drawer's: theme it with `drawer-overrides()`.

```scss
@use '@durusu/ui' as durusu;

.brand-sidebar {
    @include durusu.sidebar-overrides(
        (
            container-color: var(--durusu-sys-surface-subtle),
            border-color: transparent,
            item-border-radius: var(--durusu-sys-radius-full)
        )
    );
}
```

```html
<durusu-sidebar class="brand-sidebar">…</durusu-sidebar>
```

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).
