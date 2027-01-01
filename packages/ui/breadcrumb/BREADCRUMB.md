# Durusu UI — Breadcrumb

Shows where a page sits in a hierarchy and links back up it: Projects › Durusu › Settings. You give it the trail of links; the last crumb is the current page. Start at the top of the section, not at "Home" unless Home is useful. A site only a level deep needs a back link, not a trail, and a wizard's steps are a stepper's: a breadcrumb is not a step indicator.

```ts
import { BreadcrumbModule } from '@durusu/ui/breadcrumb';
// or each part on its own
import { Breadcrumb, BreadcrumbItem, BreadcrumbSeparator } from '@durusu/ui/breadcrumb';
```

```html
<durusu-breadcrumb>
    <durusu-breadcrumb-item><a routerLink="/projects">Projects</a></durusu-breadcrumb-item>
    <durusu-breadcrumb-item><a routerLink="/projects/durusu">Durusu</a></durusu-breadcrumb-item>
    <durusu-breadcrumb-item>Settings</durusu-breadcrumb-item>
</durusu-breadcrumb>
```

## Anatomy

| Part                              | Is                                                                                                       |
| --------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `durusu-breadcrumb`               | A `navigation` landmark, named "Breadcrumb", holding a `list`. `exportAs: 'durusuBreadcrumb'`.           |
| `durusu-breadcrumb-item`          | A crumb: a `listitem` holding your link, or the current page's text. `exportAs: 'durusuBreadcrumbItem'`. |
| separator                         | A chevron before every crumb but the first, `aria-hidden`.                                               |
| `ng-template breadcrumbSeparator` | Your own separator, drawn in place of the chevron.                                                       |
| overflow                          | Where the middle of a long trail folds: an ellipsis `<button>` that opens a menu of the hidden crumbs.   |

A crumb owns no link. Put your own `<a href>` or `routerLink` in it, and the browser keeps what is a link's: focus order, a middle click or Ctrl+click to a new tab, the visited state, the href a crawler reads. The breadcrumb dresses whatever arrives: its colour, its hover, its focus ring.

Each crumb but the first draws the separator before it, so a folded run takes its separators with it.

## Inputs

`durusu-breadcrumb`:

| Input                 | Type             | Default                  |                                                                                                               |
| --------------------- | ---------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `aria-label`          | `string`         | the labels' `navigation` | The landmark's name. Two trails on a page need two names.                                                     |
| `separator`           | `string`         | config, the chevron      | Text drawn between crumbs in place of the chevron, such as `'/'`. A separator template wins over it.          |
| `maxVisible`          | `number \| null` | config, `4`              | Past this many crumbs, the middle folds into the overflow menu. `null` never folds, whatever the config says. |
| `itemsBeforeCollapse` | `number`         | config, `1`              | Crumbs kept before the overflow button. `0` puts the button first.                                            |
| `itemsAfterCollapse`  | `number`         | config, `2`              | Crumbs kept after it, at least one: the current page.                                                         |

A count it cannot use, such as `"many"`, a fraction, or one below its least, is unset, so the config's is used; development builds warn.

| Member   |                                           |
| -------- | ----------------------------------------- |
| `folded` | Signal: whether the middle is folded now. |

`durusu-breadcrumb-item`:

| Input     | Type      | Default |                                                                       |
| --------- | --------- | ------- | --------------------------------------------------------------------- |
| `current` | `boolean` | unset   | The current page. Unset, the last crumb is, unless another is marked. |

| Member            |                                                           |
| ----------------- | --------------------------------------------------------- |
| `focus(options?)` | Focuses the crumb's link, or what else in it takes focus. |

The current crumb has `aria-current="page"`, and is plain `on-surface` text at medium weight. Set `[current]="false"` on the last crumb when the page's own heading follows the trail and the trail is its ancestors only: the last crumb stays a link, and no crumb is current.

A crumb outside a `durusu-breadcrumb` draws its content alone, with no separator, and warns in development.

## Separators

The chevron is the default, `1em` across, in `on-surface-muted`. `separator` draws text in its place; a template draws your own icon, and wins over both:

```html
<durusu-breadcrumb separator="/">…</durusu-breadcrumb>

<durusu-breadcrumb>
    <ng-template breadcrumbSeparator><svg viewBox="0 0 24 24">…</svg></ng-template>
    …
</durusu-breadcrumb>
```

Every separator is hidden from a screen reader. An icon separator turns on a right-to-left page, to point the way the trail reads. A text one is the text's: the browser mirrors `›`, and leaves `/` as it is, as neither should change.

## Overflow

With more than four crumbs (`maxVisible`), the crumbs between the first `itemsBeforeCollapse` and the last `itemsAfterCollapse` fold. The first of them holds the overflow button, after its separator, named by how many it holds: "Show 3 more pages". The rest are gone, separators and all. It folds only when that hides a crumb, and a new trail, as a navigation brings, folds as it arrives.

The button opens a menu, `role="menu"` and named "More pages", with a row for each folded crumb, in trail order. A crumb's row is a link to its href, named by its text, or by its link's `aria-label` when the crumb is only an icon.

- A plain click or Enter on a row goes through the crumb's own link: its `routerLink` navigates, and your listeners on it run.
- A middle click, or a click with Ctrl, ⌘, Shift or Alt, is the browser's: it opens the row's href in a new tab or window, as a link does.
- A folded crumb that holds a button instead, such as one that opens a dialog, is a row that presses that button.
- A folded crumb with neither, or with its button disabled, is a disabled row.

The menu is the [menu](../menu/MENU.md) component's: the arrow keys move through its rows, type-ahead finds one, Escape closes it and gives focus back to the button. It renders only while open.

Printed, the whole trail shows and the button does not: paper cannot press it.

## Layout

The crumbs wrap between each other, never inside one. To keep a long name from taking a line, cap the crumbs with `item-max-width`: past it, the text ends in an ellipsis.

```scss
.page-header {
    @include durusu.breadcrumb-overrides((item-max-width: 12rem));
}
```

The width cuts the element in the crumb, the link or a `<span>`, not the crumb, so a link's focus ring shows whole. Wrap the current page's text in a `<span>` to cut it too: bare text has no box.

An icon in a crumb, before its text, is 16px with an 8px gap, and the text after it still ends in an ellipsis when it is cut. A crumb that is only an icon names its link with `aria-label`, which also drops the gap:

```html
<durusu-breadcrumb-item>
    <a routerLink="/drive" aria-label="My drive"><svg aria-hidden="true">…</svg></a>
</durusu-breadcrumb-item>
```

The overflow button is 1.5rem square, taller than the line, and overhangs it: a folded trail is exactly as tall as a whole one. The breadcrumb has no size.

## Keyboard

The breadcrumb adds none to the trail: Tab moves through the links and the overflow button in the order they read, and Enter follows a link or opens the menu. In the menu, the menu's keys apply.

## Configuration

```ts
providers: [
    provideBreadcrumbConfig({ separator: '/', maxVisible: 5 }),
    provideBreadcrumbLabels({
        navigation: 'Fil d’Ariane',
        overflow: (count) => `Afficher ${count} ${count === 1 ? 'page' : 'pages'}`,
        overflowMenu: 'Autres pages'
    })
];
```

Nested providers merge over the ones above them, and a breadcrumb's own inputs win over both.

| Config                | Type             | Default             |
| --------------------- | ---------------- | ------------------- |
| `separator`           | `string \| null` | `null`: the chevron |
| `maxVisible`          | `number \| null` | `4`                 |
| `itemsBeforeCollapse` | `number`         | `1`                 |
| `itemsAfterCollapse`  | `number`         | `2`                 |

| Label          | Default                                                     |
| -------------- | ----------------------------------------------------------- |
| `navigation`   | `'Breadcrumb'`                                              |
| `overflow`     | `` (count) => `Show ${count} more pages` ``, "page" for one |
| `overflowMenu` | `'More pages'`                                              |

## Trails from the router

The trail is your data; the breadcrumb never reads the router. Give each route a `data.breadcrumb` and walk the activated routes at each navigation:

```ts
private readonly _router = inject(Router);

readonly crumbs = toSignal(
    this._router.events.pipe(
        filter((event) => event instanceof NavigationEnd),
        map(() => {
            const crumbs: { label: string; url: string }[] = [];
            let route = this._router.routerState.snapshot.root;
            let url = '';
            while (route.firstChild) {
                route = route.firstChild;
                const path = route.url.map((segment) => segment.path).join('/');
                if (path) url += `/${path}`;
                const label = route.data['breadcrumb'];
                if (label) crumbs.push({ label, url: url || '/' });
            }
            return crumbs;
        })
    ),
    { initialValue: [] }
);
```

```html
<durusu-breadcrumb>
    @for (crumb of crumbs(); track crumb.url; let last = $last) {
        <durusu-breadcrumb-item>
            @if (last) {
                <span>{{ crumb.label }}</span>
            } @else {
                <a [routerLink]="crumb.url">{{ crumb.label }}</a>
            }
        </durusu-breadcrumb-item>
    }
</durusu-breadcrumb>
```

Search engines read a trail from `BreadcrumbList` structured data, not from the markup. Write it from the same crumbs, as JSON-LD in the page's head: it is the document's, not the component's.

## Theming

It is chrome, with no palette: its colours are the surface's text, the ancestors muted and the page full strength, and follow every theme. A recolour goes through the overrides, by token, and themes the breadcrumbs inside the element it is on.

```scss
.docs-header {
    @include durusu.breadcrumb-overrides(
        (
            separator-color: durusu.token(outline),
            current-text-color: durusu.token(primary)
        )
    );
}
```

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

The overflow button's state layer has no colour of its own: it is the button's, at the system's `opacity-hover` and `opacity-press`. A focused button shows the ring, and no focus layer.

## Accessibility

- A `navigation` landmark, named; its crumbs a `list` of `listitem`s, read as "list, 5 items". ARIA roles, not `<ol>` and `<li>`: a crumb is a component, and projection cannot put one in an `<li>`. A screen reader hears no difference.
- The current crumb has `aria-current="page"`.
- The separators are `aria-hidden`, inside the crumbs: they add no items.
- The overflow button is named by what it holds, "Show 3 more pages", and carries the menu trigger's `aria-haspopup="menu"` and `aria-expanded`.
- In forced colours, links are `LinkText`, the page and separators `CanvasText`, and the overflow button gets the system's button border.
