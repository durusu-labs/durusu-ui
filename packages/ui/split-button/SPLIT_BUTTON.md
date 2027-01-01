# Durusu UI — Split button

The action you take most, joined to a chevron that opens a menu of the others. `<durusu-split-button>` renders two buttons of the button system side by side: the action, which emits `action`, and a menu button that opens the `<durusu-menu>` written inside it.

```html
<durusu-split-button menuLabel="More save options" (action)="save()">
    Save
    <durusu-menu aria-label="Save options">
        <button menuItem (click)="saveAsDraft()">Save as draft</button>
        <button menuItem (click)="saveAsTemplate()">Save as template</button>
    </durusu-menu>
</durusu-split-button>
```

```ts
import { SplitButtonModule } from '@durusu/ui/split-button';
```

`SplitButtonModule` brings the split button, `SplitButtonOption` and the menu its menu is made of (`MenuModule`). Import `SplitButton` on its own when you import the menu classes yourself.

## When to use

| For                                                          | Use                        |
| ------------------------------------------------------------ | -------------------------- |
| One action most people take, and a few related ones fewer do | a split button             |
| A choice of actions with no clear first one                  | a button that opens a menu |
| One action                                                   | a button                   |
| Two or three actions all used often                          | buttons side by side       |
| Picking a value rather than taking an action                 | a select                   |

The menu holds variants of the action ("Save as draft", "Save and close"), not unrelated commands. The action does the same thing every time: do not make it repeat the last menu choice.

## Anatomy

- **host** — `durusu-split-button`; holds the group and the menu.
- **group** — a `durusu-button-group` that joins the halves, gives them one appearance, colour and size and, for `raised`, casts the shadow.
- **action** — a `durusuButton` with your label and optional leading icon. Its joined corners are square. In a narrow space it gives way first: a long label is cut with an ellipsis and the menu button keeps its width.
- **menu button** — a `durusuIconButton` holding a chevron alone; square. Its joined corners are square and its edge overlaps the action's, so the two edges are one line.
- **divider** — for `filled`, `tonal` and `raised`: a 1px hairline in the content colour, which the button group draws at its `divider-opacity`. `outlined` halves share their edge instead.
- **menu** — the `<durusu-menu>` you write inside; it renders in an overlay.

## API

### `<durusu-split-button>`

exportAs `durusuSplitButton`

| Input                 | Type                                            | Default                  | Description                                                                                                         |
| --------------------- | ----------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `appearance`          | `'filled' \| 'tonal' \| 'raised' \| 'outlined'` | config, `'filled'`       | The appearance of both halves.                                                                                      |
| `color`               | `ColorWithNeutral`                              | config, `'primary'`      | The colour of both halves: a colour role, or `neutral` for grey.                                                    |
| `size`                | `'small' \| 'medium' \| 'large'`                | config, `'medium'`       | The size of both halves.                                                                                            |
| `type`                | `'button' \| 'submit' \| 'reset'`               | `'button'`               | The type of the action button. The menu button is always `type="button"`.                                           |
| `disabled`            | `boolean`                                       | `false`                  | Turns off both halves.                                                                                              |
| `menuDisabled`        | `boolean`                                       | `false`                  | Turns off the menu button alone; closes an open menu.                                                               |
| `loading`             | `boolean`                                       | `false`                  | The action is busy: see [Loading](#loading).                                                                        |
| `disabledInteractive` | `boolean`                                       | config, `false`          | A disabled split button stays focusable and hoverable, marked `aria-disabled`.                                      |
| `menuLabel`           | `string`                                        | labels, `'More options'` | The menu button's accessible name.                                                                                  |
| `value`               | `T`                                             | —                        | Two-way. The value of the option the action takes: see [A menu option as the action](#a-menu-option-as-the-action). |

| Output   | Type         | Description                                                                      |
| -------- | ------------ | -------------------------------------------------------------------------------- |
| `action` | `MouseEvent` | The action button was pressed. A disabled or loading split button emits nothing. |

| Method                     | Description                                                                |
| -------------------------- | -------------------------------------------------------------------------- |
| `focus(options?, origin?)` | Focuses the action button; with an `origin`, as if by keyboard or pointer. |
| `openMenu()`               | Opens the menu and focuses its first item, unless the menu is blocked.     |
| `closeMenu()`              | Closes the menu.                                                           |
| `isMenuOpen()`             | Whether the menu is open, or on its way in.                                |

### `button[menuItem][splitButtonOption]`

| Input               | Type      | Description                                                  |
| ------------------- | --------- | ------------------------------------------------------------ |
| `splitButtonOption` | `unknown` | The value the split button takes when this option is chosen. |

### Content

| Content                                     | Goes to                                                                                                     |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| text and inline elements                    | the action's label                                                                                          |
| an `<svg>`, `<img>` or `durusu-icon`, first | the action's leading icon, sized and spaced as on a button                                                  |
| one `<durusu-menu>`                         | the menu (required). Its own inputs and outputs work as usual: `position`, `align`, `(opened)`, `(closed)`. |

The menu hangs from the whole split button, not from the chevron: it is as wide as the split button, and wider only when an item needs the room, up to the room the viewport leaves. It lines up with the split button's end edge, which is the left edge under RTL, unless the menu names an `align`; a `width="fixed"` on the menu gives it the menu's own width instead.

## Appearances and colours

`appearance` is `filled` (one per view), `tonal`, `raised` or `outlined`, applied to both halves. There is no `text` split button: with no fill or edge, its halves would float apart. Development builds warn when one is given, and use the config's appearance instead. For a quiet action with a menu, use a text button that opens a menu.

`color` takes any colour role; a destructive action is filled `danger`, and its menu offers the gentler alternatives. `neutral` gives grey halves, as a neutral button's: filled is the inverse surface, tonal the `surface-strong` wash.

## Sizes

`small`, `medium` and `large` set the height and padding, as a button's; every size shares the button's corner. The menu button is square: 32px wide small, 36px medium and 40px large, with a 16px, 20px and 24px chevron. The hit area of each half stays at least 1.5rem (2.75rem on coarse pointers).

<!-- sizes:start: generated by tools/scripts/component-tokens.mjs -->

| Token                 | Small  | Medium    | Large    |
| --------------------- | ------ | --------- | -------- |
| `<size>-menu-width`   | `2rem` | `2.25rem` | `2.5rem` |
| `<size>-chevron-size` | `1rem` | `1.25rem` | `1.5rem` |

<!-- sizes:end -->

## Icons

Write a leading icon first and hide it from screen readers: the label names the action. The split button has no trailing icon; the chevron is its end. Beside an icon, wrap the label in a `<span>` so that a long one is cut with an ellipsis.

```html
<durusu-split-button appearance="outlined" menuLabel="More download options">
    <svg aria-hidden="true">…</svg>
    <span>Download</span>
    <durusu-menu aria-label="Download options">…</durusu-menu>
</durusu-split-button>
```

## A menu option as the action

Where the menu chooses what the action button does, and the choice stays until the next one, mark the menu items with `splitButtonOption` and bind `[(value)]`. Write no label on the split button: the action button shows the chosen option's.

```html
<durusu-split-button menuLabel="Choose how to merge" [(value)]="method" (action)="run(method())">
    <durusu-menu aria-label="How to merge">
        <button menuItem splitButtonOption="merge">Merge</button>
        <button menuItem splitButtonOption="squash">Squash and merge</button>
        <button menuItem splitButtonOption="rebase">Rebase and merge</button>
    </durusu-menu>
</durusu-split-button>
```

- An option is a radio item of the menu, and the one in use is checked. Do not set `menuItemType` or `checked` on it.
- Choosing an option sets `value` and changes the label. It runs nothing: `action` emits when the action button is pressed. To run it at once as well, call your handler from the item's `(click)`.
- The label is the item's own text, without its icon and its hint, and follows it when it changes. An icon written on the split button stays in front of it.
- Set `value` to the value of an option. When it matches none, the first option that can be chosen is shown as the action, the value stays as it is, and a development warning says so.
- Items without `splitButtonOption` stay plain actions, so a menu can hold both.
- The split button grows and shrinks with the label. Give it a fixed width where that would move what follows it, and name the menu button for the choice, such as "Choose how to merge".

## States

- **Hover and press:** each half takes its own state layer, in its content colour.
- **Open:** the menu button keeps the hover tint and its chevron turns over (180°, 150ms, `easing-move`).
- **Focus:** each half is a tab stop with a button's 2px `primary` ring, 2px off its edge. At the joint the ring lies over the neighbour, and the gap is filled with `surface` so that it shows on the neighbour's fill.
- **Disabled:** both halves take the button's neutral disabled colours; the divider follows the faded content colour.

## Loading

`loading` puts the button's spinner in place of the leading icon, or over the label when there is none, and keeps the width. Until it is done, neither half does anything: the action is `aria-busy`, and the menu button is drawn disabled and marked `aria-disabled` but keeps its place in the tab order, so focus is never lost. An open menu closes.

## Forms

The action is `type="button"` unless you set `type="submit"`; the menu button never submits. The menu renders in an overlay, outside the form, so its items call your code rather than submitting:

```html
<form [formGroup]="form" (ngSubmit)="save()">
    <durusu-split-button type="submit" menuLabel="More save options">
        Save
        <durusu-menu aria-label="Save options">
            <button menuItem (click)="saveAndClose()">Save and close</button>
        </durusu-menu>
    </durusu-split-button>
</form>
```

## Keyboard

| Key                     | On the menu button                                   |
| ----------------------- | ---------------------------------------------------- |
| Enter, Space, ArrowDown | Opens the menu on its first item                     |
| ArrowUp                 | Opens the menu on its last item                      |
| Escape (in the menu)    | Closes the menu and returns focus to the menu button |
| Tab (in the menu)       | Closes the menu and moves on                         |

The action button takes Enter and Space as any button does. Inside the menu, the menu's keys apply: arrows, Home, End and type-ahead.

## Configuration

```ts
import { provideSplitButtonConfig, provideSplitButtonLabels } from '@durusu/ui/split-button';

providers: [
    provideSplitButtonConfig({ appearance: 'tonal', size: 'small' }),
    provideSplitButtonLabels({ menu: 'More actions' })
];
```

| Option                | Default     |
| --------------------- | ----------- |
| `appearance`          | `'filled'`  |
| `color`               | `'primary'` |
| `size`                | `'medium'`  |
| `disabledInteractive` | `false`     |

Nested providers merge over the ones above them, and a split button's inputs win over both.

Words are apart, for localization: `provideSplitButtonLabels()` takes `menu`, the menu button's name, `'More options'` unless set. `SplitButtonAppearance` types the appearances.

## Development warnings

| When                                                                                 | Warning                                                                              |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| `appearance` (or the config's) is `text`, or any value not a `SplitButtonAppearance` | it is not a split button appearance; the config's appearance, else `filled`, is used |
| `value` matches none of the `[splitButtonOption]` items                              | the first option that can be chosen is shown as the action                           |

## Theming

The halves are buttons: theme their colours, height, type and corner with `button-overrides()`, which reaches the halves of every split button under the selector. Its `border-radius` rounds the outer corners; the joined corners stay square. The split button's own tokens cover what joins them:

```scss
@use '@durusu/ui' as durusu;

.checkout {
    @include durusu.button-overrides(
        (filled-background-color: oklch(52% 0.17 155), border-radius: durusu.token(radius-full))
    );
    @include durusu.button-group-overrides((divider-opacity: 0.5));
    @include durusu.split-button-overrides((medium-menu-width: 2.5rem));
}
```

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

An unknown token fails the build.

## Accessibility

- The menu button follows the menu button pattern: `aria-haspopup="menu"`, `aria-expanded`, and `aria-controls` pointing at the open menu.
- It is named by `menuLabel`. Say what the menu holds: "More save options", not "More".
- Name the menu itself with `aria-label` on the `<durusu-menu>`.
- The chevron is `aria-hidden`.
- The halves are two tab stops, so the action stays one press away.
- In forced colours both halves draw `ButtonText` edges, joined into one line at the seam.
- Right to left, the menu button sits at the end, on the left: the layout uses logical properties throughout.
