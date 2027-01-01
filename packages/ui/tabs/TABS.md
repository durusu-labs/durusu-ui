# Durusu UI — Tabs

Switches between views of the same subject. A tab group draws a row of tabs over their panels, or a rail of them beside the panels; a tab nav draws the same row of links for pages that each have their own address.

```html
<durusu-tab-group aria-label="Account" [(value)]="section">
    <durusu-tab label="Profile" value="profile">…</durusu-tab>
    <durusu-tab label="Billing" value="billing">…</durusu-tab>
    <durusu-tab label="Archived" value="archived" disabled>…</durusu-tab>
</durusu-tab-group>
```

```ts
import { Tab, TabGroup } from '@durusu/ui/tabs';

readonly section = signal('billing');
```

Import the standalone classes you use, or `TabsModule`, which brings the group, the tab, the `tabLabel` and `tabContent` templates, the nav and its links.

## When to use

| For                                                        | Use                                 |
| ---------------------------------------------------------- | ----------------------------------- |
| Two to seven views of one subject, one shown at a time     | a tab group                         |
| Pages of a section, each with its own address              | a tab nav, with the router's outlet |
| One choice with no panel: a filter, a setting, a view mode | a toggle-button group               |
| More than seven views                                      | a select, or a side navigation      |
| Steps that must be done in order                           | a stepper                           |

Labels are short nouns, one or two words. Tabs change the view, not the page: for pages, use the nav's links. Do not nest tab sets; development builds warn when a group sits in another group's tab, and when a group has fewer than two tabs or more than seven.

## Anatomy

- **List**: the row of tabs, on a 1px `outline-subtle` rule.
- **Tab**: one trigger, with its focus ring. It has no background: its label's colour shows hover and a press.
- **Indicator**: the 2px `primary` bar under the active tab. It slides from the last tab to the new one.
- **Panel**: the content region, 24px below the bar.

## Selection: by value or by place

Give each tab a `value` and bind the group's `[(value)]`. The selection then follows the tab, not its place: a tab shown only to admins, or a reordered list, leaves the same tab selected.

Without values, bind `[(selectedIndex)]`, from 0. The selection still follows its tab when tabs before it are added or removed, and the group writes the new index. Either binding can be bound, or both: the one that changed last wins, and the group writes the other to match.

- `(selectionChange)` emits for the user's moves only, a click or a key, with `{ index, value }`. A value or index you set in code changes the tab and emits nothing.
- A selection that cannot stand goes to the nearest tab that can: the same place, then the next, then the one before. Removing the selected last tab selects the one before it; disabling the selected tab, the one after. An index you set past the end warns in development.
- A value no tab has, as when its tab is removed, is put back to the selected tab's. Choosing a tab with no value clears the value.

## `<durusu-tab-group>`

| Input / output      | Type                                        | Default               | Notes                                                      |
| ------------------- | ------------------------------------------- | --------------------- | ---------------------------------------------------------- |
| `value`             | `unknown`                                   |                       | Two-way. The selected tab's `value`.                       |
| `selectedIndex`     | `number`                                    | `0`                   | Two-way. The selected tab's place.                         |
| `orientation`       | `'horizontal' \| 'vertical'`                | config → `horizontal` | A bar above the panels, or a rail beside them.             |
| `align`             | `'start' \| 'center' \| 'end' \| 'stretch'` | config → `start`      | A bar's: `stretch` shares it. A rail stacks from the top.  |
| `activation`        | `'automatic' \| 'manual'`                   | config → `automatic`  | Manual: the arrow keys move focus; Enter or Space selects. |
| `renderMode`        | `'lazy' \| 'eager'`                         | config → `lazy`       | See [Panels](#panels).                                     |
| `aria-label`        | `string`                                    |                       | Names the tablist, where no heading does.                  |
| `aria-labelledby`   | `string`                                    |                       | Names it by a heading. Ignored with `aria-label`.          |
| `(selectionChange)` | `TabChange`                                 |                       | `{ index, value }`, for the user's moves.                  |

`focus()` focuses the tab in the tab order, the selected one: after a dialog closes, or from a skip link. Reach it through `exportAs: 'durusuTabGroup'` or a `viewChild`.

## `<durusu-tab>`

| Input             | Type      | Notes                                                   |
| ----------------- | --------- | ------------------------------------------------------- |
| `label`           | `string`  | Its label, unless a `tabLabel` template gives one.      |
| `value`           | `unknown` | What the group's `[(value)]` takes when it is selected. |
| `disabled`        | `boolean` | Not selectable; the arrow keys pass it by.              |
| `aria-label`      | `string`  | Names an icon-only tab.                                 |
| `aria-labelledby` | `string`  | Ignored with `aria-label`.                              |

### Icons and counts

For more than a string, an icon or a count, give the tab a label template:

```html
<durusu-tab value="inbox">
    <ng-template tabLabel>
        <svg viewBox="0 0 24 24" aria-hidden="true">…</svg>
        Inbox
        <durusu-badge>12</durusu-badge>
    </ng-template>
    …
</durusu-tab>
```

An `<svg>` in the label is 20px, in the label's colour; the icon, the words and a count are 8px apart. A count is a badge in the text, read with the label: "Inbox 12".

## Panels

Focus in a panel that hides, as when code selects another tab, goes to the selected tab.

A panel is drawn when its tab is first selected, and kept: leave a tab with a half-typed form and come back to it as it was. The panel area is as tall as the panel shown.

On a change the panels dissolve: the new one fades in at once while the last one, held over it, fades out, so no frame is ever empty, and the area eases from the last panel's height to the new one's, so what follows the tabs moves rather than jumps; beside a rail, from no less than the rail. Switched back mid-fade, the panel fading in fades out instead. The first panel does not fade in as the page loads.

Content written straight into a tab is built with the page, selected or not: Angular builds content where it is written. To wait until the tab is first opened, wrap it:

```html
<durusu-tab label="Report">
    <ng-template tabContent><app-report /></ng-template>
</durusu-tab>
```

`renderMode="eager"` draws every panel at once, the unselected ones hidden.

## Tab links

For tabs that are pages, each with its own address, use a nav of links, with the router's outlet as the panel:

```html
<nav tabNav aria-label="Project">
    <a tabLink routerLink="overview" routerLinkActive #overview="routerLinkActive"
       [current]="overview.isActive">Overview</a>
    <a tabLink routerLink="issues" routerLinkActive #issues="routerLinkActive"
       [current]="issues.isActive">Issues</a>
</nav>
<router-outlet />
```

| On            | Input      | Type                                        | Notes                                    |
| ------------- | ---------- | ------------------------------------------- | ---------------------------------------- |
| `nav[tabNav]` | `align`    | `'start' \| 'center' \| 'end' \| 'stretch'` | config → `start`.                        |
| `a[tabLink]`  | `current`  | `boolean`                                   | The current page: `aria-current="page"`. |
| `a[tabLink]`  | `disabled` | `boolean`                                   | `aria-disabled`, out of the tab order.   |

A disabled link stops clicks, the router's too; a middle click or "open in new tab" still follows its `href`, so bind no `href` (or `routerLink`) to a link that must not be followed at all. Links may sit in list items, `<ul><li><a tabLink>`; `align="stretch"` shares the bar only between links that are its children.

The links stay links: each is a stop for Tab, and the arrow keys do not move between them. A nav is a navigation landmark; name it. A `button[tabLink]` works too, and with no `type` is given `type="button"`, so that it never submits a form.

## States

| State          | Tab                                                                                                                                                               |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rest           | The label in `on-surface-muted`.                                                                                                                                  |
| Hover, press   | No background: the label turns `on-surface` on hover and `primary` while pressed, in 150ms. The active tab stays `primary`.                                       |
| Keyboard focus | A 2px `primary` ring alone, no tint, inside the tab, which the bar would clip outside it.                                                                         |
| Active         | The label and the indicator in `primary`. The label's colour changes as the indicator arrives.                                                                    |
| Disabled       | The label in `on-surface` at `opacity-disabled-content`, unchanged on hover. A disabled current link's indicator is `on-surface` at `opacity-disabled-container`. |

The tab’s top corners are `radius-lg`, so the ring is round where it meets the space above, and square on the rule. On a rail, the inline-start corners are round.

## Orientation

A bar sits above the panels. `orientation="vertical"` makes a rail beside them: the tabs stack from the top, their labels at the start, and the rule and the indicator run down the rail's inline end, on the left right to left. The rail is never squeezed; the panel gives way, and with less than 10rem left beside the rail, it goes under it. A nav is always a bar.

## More tabs than room

A bar that overflows scrolls sideways; its edges fade where there is more, and paging buttons at each end, Durusu icon buttons, scroll it by most of its width. They are out of the tab order: the arrow keys and focus already scroll the bar. The selected tab is brought into view, within the bar only, never scrolling the page.

## Size

Tabs have no size input. A tab is 2.25rem tall, 36px, and never smaller than 1.5rem.

## Keyboard

| Key                       | Does                                                 |
| ------------------------- | ---------------------------------------------------- |
| Tab                       | Into the tabs, to the selected one; out to the panel |
| ← → (a bar), ↑ ↓ (a rail) | The previous or next enabled tab, round the ends     |
| Home, End                 | The first or last enabled tab                        |
| Enter, Space              | Selects the focused tab, with `activation="manual"`  |

Right to left, ← and → turn round. Keys with Alt, Ctrl or ⌘ are the browser's. Leaving the tabs, the tab stop goes back to the selected tab.

## Accessibility

- The group is a `tablist` of `tab`s, each controlling its `tabpanel`; `aria-selected` marks the selected one. Only the selected tab is a Tab stop.
- The tablist takes the group's `aria-label` or `aria-labelledby`; the group's own element does not keep them.
- `aria-controls` points to a panel only once it is drawn.
- A panel is focusable, so a panel of text alone is reached by Tab.
- A disabled tab is a disabled button: skipped by the keys, read as unavailable.
- Forced colours show the indicator in `Highlight`, a disabled current link's in `GrayText`, and the rule as a `CanvasText` border.

## Configuration and labels

```ts
providers: [
    provideTabsConfig({ align: 'stretch', activation: 'manual' }),
    provideTabsLabels({
        scrollBackward: 'Défiler vers l’arrière',
        scrollForward: 'Défiler vers l’avant'
    })
];
```

| Setting       | Default      |
| ------------- | ------------ |
| `orientation` | `horizontal` |
| `align`       | `start`      |
| `activation`  | `automatic`  |
| `renderMode`  | `lazy`       |

| Label            | Default             |
| ---------------- | ------------------- |
| `scrollBackward` | Scroll tabs back    |
| `scrollForward`  | Scroll tabs forward |

Each provider layers over its ancestors', and a group's or nav's inputs win over both. Labels are merged one by one, so a nearer provider that changes one keeps the rest.

## Ripple

While the app's ripples are on, a pressed tab ripples behind its label, under the indicator. They are off by default; see [RIPPLE.md](../ripple/RIPPLE.md).

## Theming

```scss
@use '@durusu/ui' as durusu;

.settings {
    @include durusu.tabs-overrides(
        (
            indicator-width: 3px,
            indicator-background-color: durusu.token(tertiary),
            selected-text-color: durusu.token(tertiary)
        )
    );
}
```

`tabs-overrides()` sets the tokens on the selector it is in, for every group and nav under it. A name it does not know fails the build. One set of tokens serves groups and navs.

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

The paging buttons are icon buttons, themed with `button-overrides()`.

Motion follows the theme's motion tokens: reduced motion shortens the slide and the fade, and motion turned off app-wide removes them.
