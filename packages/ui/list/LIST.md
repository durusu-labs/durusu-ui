# Durusu UI — List

The list styles the browser's own lists. On a `<ul>` or an `<ol>`, items that hold text get bullets, numbers or checks. Items that use the row parts are rows: what starts them, their content in the order it is written, and what ends them. On a `<dl>`, it lists terms and their values.

```html
<ul durusuList dividers="inset" aria-label="Messages">
  <li listItem>
    <durusu-avatar color="primary" aria-hidden="true">WK</durusu-avatar>
    <span listItemTitle>Wanjiru Kamau</span>
    <span listItemDescription>Can we move the review to Friday?</span>
    <span listItemEnd>
      <span>9:41</span>
      <durusu-badge color="primary" aria-label="2 unread">2</durusu-badge>
    </span>
  </li>
</ul>
```

```ts
import { ListModule } from '@durusu/ui/list';
```

## When to use

| For                                                         | Use                           |
| ----------------------------------------------------------- | ----------------------------- |
| Points, steps or features in running text                   | a list, with markers          |
| Terms and their values: a plan's details, a file's metadata | a list on a `<dl>`            |
| Rows to read, or to follow to somewhere else                | a list of rows                |
| Rows the person chooses one or more of, as a value          | a listbox                     |
| Rows in a field's pop-up                                    | a select or a combobox        |
| Several hundred rows or more                                | a virtual list                |
| Data compared across columns, sorted or filtered            | a table                       |
| A group of content about one subject, with its own surface  | a card, which may hold a list |

## Anatomy

1. **The list**: `durusuList` on a `<ul>`, an `<ol>` or a `<dl>`. It holds the dividers, the markers and, on a `<dl>`, the layout.
2. **An item**: `listItem` on an `<li>`. With text alone it is a content item, with its marker. As soon as it holds a row part, it is a row, laid out in three columns:
   1. **Start**: a `<durusu-avatar>` or a `<durusu-icon>`, with no directive, or any element marked `listItemStart`. In an `<ol>`, an empty start shows the row's number.
   2. **Content**: everything else, stacked in the order it is written: an overline, the `listItemTitle`, the `listItemDescription`, a line of badges.
   3. **End**: the element marked `listItemEnd`. Its children stack at the row's end, a time over an unread count, or sit in a line with `layout="inline"`.
3. **The action**: `listItemAction` on the link or button the row stands for. A press anywhere on the row follows it.
4. **A divider** under each item but the last, when the list has them.

On a `<dl>`, the items are the browser's own `<dt>` and `<dd>`, grouped in a `<div>` when you like. They need no directive.

## `[durusuList]`

`List`, exported as `durusuList`, on `ul`, `ol` or `dl`. A `<ul>` or an `<ol>` says `role="list"` again, because Safari drops a list's role when its markers are hidden.

| Input      | Type           | Default     | Description                                                                                                                                                                   |
| ---------- | -------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `marker`   | `ListMarker`   | `'auto'`    | The markers. `auto` keeps the element's own: bullets on a `<ul>`, numbers on an `<ol>`, none on a list of rows or a `<dl>`, numbers in the start column on an `<ol>` of rows. |
| `dividers` | `ListDividers` | from config | `none`, `full`, or `inset`, which starts at the content so that what starts the rows reads as one column.                                                                     |
| `layout`   | `ListLayout`   | from config | On a `<dl>`: `stacked`, each value under its term, or `inline`, beside it.                                                                                                    |
| `start`    | `number`       | `1`         | On an `<ol>`: the first number, of content items and of rows.                                                                                                                 |

`ListMarker` is `auto`, `none`, `check`, `disc`, `circle`, `square`, `decimal`, `decimal-leading-zero`, `lower-alpha`, `upper-alpha`, `lower-roman` or `upper-roman`. `check` draws a check in the success colour. The ordered kinds also number the rows of an `<ol>`.

`resolvedDividers` and `resolvedMarker` give what is in effect.

### Rows

Every row is at least `3.5rem` tall, 56px, with a `2.5rem` start box that holds a medium avatar or centres a `1.5rem` icon, so a row grows with the reader's text. Where the content would be left with under `5rem`, the end goes to a line of its own. Content items and terms keep the text's size. For denser or roomier rows, retoken the list with `list-overrides()`:

```scss
@use '@durusu/ui' as durusu;

// 40px rows with a small avatar.
.contacts {
  @include durusu.list-overrides(
    (
      row-height: 2.5rem,
      start-size: 32px,
      row-gap: 12px,
      row-padding-inline: 12px,
      row-padding-block: 4px
    )
  );
}
```

## `li[listItem]`

`ListItem`, exported as `listItem`. It must be a child of a `durusuList`.

| Input      | Type         | Default | Description                                                                                                                                                                             |
| ---------- | ------------ | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `current`  | `RowCurrent` | `false` | Marks the row that stands for where the person is. `true` is announced as the current page on a link, and as current otherwise; `page`, `step`, `location`, `date` and `time` are kept. |
| `disabled` | `boolean`    | `false` | Greys the row, and takes its action out of reach.                                                                                                                                       |

`RowCurrent` comes from `@durusu/base/a11y`. `aria-current` goes on the action when the row has one, and on the `<li>` when it does not.

## Parts

| Part                  | Selector                                      | Inputs                                                           |
| --------------------- | --------------------------------------------- | ---------------------------------------------------------------- |
| `ListItemStart`       | `[listItemStart]`                             |                                                                  |
| `ListItemTitle`       | `[listItemTitle]`                             |                                                                  |
| `ListItemDescription` | `[listItemDescription]`                       | `lines`: how many lines before it is cut short. Defaults to one. |
| `ListItemEnd`         | `[listItemEnd]`                               | `layout`: `stacked` (default) or `inline`.                       |
| `ListItemAction`      | `a[listItemAction]`, `button[listItemAction]` |                                                                  |

The title is cut short on one line, and so is the description unless it has `lines`. When either runs to more than one line, the start and the end move to the row's top.

Put end icons, such as a chevron, inside `listItemEnd`: a bare `<durusu-icon>` directly in the item starts it.

## Rows that are links or buttons

Put `listItemAction` on the row's one link or button, usually the title itself:

```html
<nav aria-label="Settings">
  <ul durusuList>
    <li listItem [current]="page === 'security'">
      <durusu-icon name="lock" />
      <a listItemTitle listItemAction href="/settings/security">Security</a>
      <span listItemDescription>Password and sign-in</span>
      <span listItemEnd><durusu-icon name="chevron-right" directional /></span>
    </li>
  </ul>
</nav>
```

- The action stretches over the whole row, so a press anywhere follows it. The row shows hover, press and a focus ring when the action has keyboard focus.
- Other buttons and links in the row, such as a star in the end, stay targets of their own above the action.
- One action a row. A second one warns in development.
- A disabled row's link gets `aria-disabled="true"` and `tabindex="-1"`, and its clicks are stopped; a disabled row's button gets `disabled`.

## The current row

By default the current row is washed in `primary`, as a chosen option and the sidebar's current item are, and its title is `primary`, darkened in the light scheme to stay readable on the wash. To raise it off the page instead, retoken it:

```scss
.conversations {
  @include durusu.list-overrides(
    (
      current-background-color: durusu.token(surface),
      current-elevation-shadow: durusu.token(elevation-1),
      current-title-text-color: durusu.token(on-surface)
    )
  );
}
```

The dividers beside the current row step aside.

## Description lists

```html
<dl durusuList layout="inline" dividers="full">
  <div><dt>Plan</dt><dd>Team, billed yearly</dd></div>
  <div><dt>Seats</dt><dd>12 of 15 used</dd></div>
</dl>
```

The terms are `label-medium` in `on-surface-muted`, the values `body-medium` in `on-surface`. In the inline layout the terms take up to 40% of the width, and every value starts in the same column.

## Accessibility

- **Semantics:** the native `<ul>`, `<ol>`, `<li>`, `<dl>`, `<dt>` and `<dd>` keep theirs. Rows are list items; the row's action is a real link or button.
- **Name the list** with `aria-label` or `aria-labelledby` when there is more than one on the page. A list of navigation links goes in a `<nav>` with its own name.
- **Avatars and icons** that repeat the name beside them are hidden with `aria-hidden="true"`. A bare `<durusu-icon>` is decorative unless it is named.
- **End text** is read after the content. Name what is not words, such as a count badge (`aria-label="2 unread"`), and say a status in words, not by colour alone.
- **Contrast:** under forced colours the current row is outlined in `Highlight`, the focus ring is drawn in `Highlight`, and disabled text is `GrayText`.
- **Print:** the current row drops its shadow, and no row is split across pages.

## Configuration

```ts
import { provideListConfig } from '@durusu/ui/list';

providers: [provideListConfig({ dividers: 'full' })];
```

| Option     | Type           | Default     |
| ---------- | -------------- | ----------- |
| `dividers` | `ListDividers` | `'none'`    |
| `layout`   | `ListLayout`   | `'stacked'` |

Nested providers merge over the ones above them, and a list's own inputs win over both.

## Theming

`list-overrides()` retokens the lists under a selector, and fails the build on an unknown token:

```scss
@use '@durusu/ui' as durusu;

// Rows as separate rounded tiles on a filled ground.
.projects {
  ul {
    display: grid;
    gap: 8px;
  }

  @include durusu.list-overrides(
    (
      row-border-radius: durusu.token(radius-xl),
      row-background-color: durusu.token(surface-subtle)
    )
  );
}
```

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

The row tokens come from the row model (`@durusu/base/a11y` and `list/_row.scss`): rows at least 3.5rem tall with a 40px start box, `radius-lg`; the title `title-medium`, semibold, in `on-surface`, the description `body-medium` and the end text `label-medium` in `on-surface-muted`, the medium step of each; dividers `outline-subtle`; the state layer fades in 150ms, as a panel row's does.

## Files

| File                | What it holds                                                   |
| ------------------- | --------------------------------------------------------------- |
| `list.ts`           | `List`                                                          |
| `list-item.ts`      | `ListItem`                                                      |
| `list-slots.ts`     | The row's parts and its action                                  |
| `list-types.ts`     | `ListMarker`, `ListDividers`, `ListLayout`, `ListItemEndLayout` |
| `list-config.ts`    | `ListConfig`, `provideListConfig()`                             |
| `list-errors.ts`    | The development warnings                                        |
| `list-module.ts`    | `ListModule`                                                    |
| `_list-tokens.scss` | The tokens: the row model's, and the list's own                 |
| `_list-theme.scss`  | `overrides()`, forwarded as `list-overrides()` by `@durusu/ui`  |
| `list.scss`         | The styles                                                      |
