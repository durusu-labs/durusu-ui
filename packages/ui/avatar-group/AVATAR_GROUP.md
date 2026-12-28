# Durusu UI — Avatar group

`@durusu/ui/avatar-group`: avatars together. `<durusu-avatar-group>` overlaps them in a row, lays them on a grid, or fits two into one avatar's place. Past `maxVisible`, the rest are counted into "+N". For the avatars themselves, see [AVATAR.md](../avatar/AVATAR.md).

```ts
import { AvatarGroup, AvatarGroupOverflow } from '@durusu/ui/avatar-group';
// or the group and its "+N" at once, with the avatars
import { AvatarGroupModule } from '@durusu/ui/avatar-group';
import { AvatarModule } from '@durusu/ui/avatar';
```

```html
<durusu-avatar-group>
    @for (person of editors; track person.id) {
    <durusu-avatar [imageUrl]="person.photo">{{ person.name | avatarInitials }}</durusu-avatar>
    }
</durusu-avatar-group>
<span>Ada Lovelace, Grace Hopper and 5 others are editing</span>
```

## `<durusu-avatar-group>`

| Input          | Default             | What it does                                                                         |
| -------------- | ------------------- | ------------------------------------------------------------------------------------ |
| `layout`       | config: `'stack'`   | `stack`, overlapped in a row; `grid`, spaced apart and wrapping; `pair`, two in one. |
| `maxVisible`   | config: `4`         | Avatars shown before the rest are counted into "+N", at least 1. `Infinity` for all. |
| `size`         | the avatar config's | The size of avatars that set none of their own.                                      |
| `showOverflow` | config: `true`      | Whether "+N" is shown, the group's own or yours.                                     |
| `aria-label`   | none                | Who is in the group, where nothing beside it says. Named, it is a `group`.           |

`overflowCount()`, a signal, is how many avatars are hidden. Exported as `durusuAvatarGroup`.

Only **direct** children are counted and hidden. An avatar wrapped in a link or a button is sized and overlapped like the others but is always shown.

"+N" is drawn in the neutral colours, `surface-strong` with `on-surface` text, and takes the first avatar's size, type and shape, so it matches the row. A count too long for a circle, such as "+1499", widens it into a pill. It reads "+3" in a right-to-left page too.

### Stack

The default. Each avatar overlaps the one before it by 8px, or 4px when small so that two initials stay whole, and is ringed `2px` in the surface to part them. A neutral avatar's wash is laid over an opaque surface disc, so the avatar beneath never shows through. The group holds the avatars' statuses and badges, so that one stays whole above the next avatar.

### Grid

`layout="grid"` spaces avatars 8px apart and wraps them, as in a member list.

### Pair

`layout="pair"` fits the first two avatars into one avatar's box: the first at the top start, the second over it at the bottom end, ringed to part them. It is the mark of a group conversation in an inbox, beside one-to-one conversations in the same column. A pair shows two whatever `maxVisible` says, and no "+N". Its avatars are `pair-scale` of the box, 70% by default. A pair with one avatar draws it at full size.

```html
<durusu-avatar-group layout="pair">
    <durusu-avatar [imageUrl]="grace.photo">GH</durusu-avatar>
    <durusu-avatar [imageUrl]="katherine.photo">KJ</durusu-avatar>
</durusu-avatar-group>
```

### Naming a group

Like its avatars, a group is skipped until named. Beside a list of names, leave it unnamed. Where it stands alone, name it once with who is in it; that says more than a name on each avatar, and covers the hidden ones too:

```html
<durusu-avatar-group maxVisible="3" aria-label="Shared with Ana, Ben and 4 others">
    @for (person of team; track person.id) {
    <durusu-avatar [imageUrl]="person.photo">{{ person.name | avatarInitials }}</durusu-avatar>
    }
</durusu-avatar-group>
```

## `[avatarGroupOverflow]`

The group's own "+N" is decorative. For a menu, a popover or a link to the full list, put `avatarGroupOverflow` on your own `<button>` or `<a>` inside the group, and name it with what it opens:

```html
<durusu-avatar-group maxVisible="3" [aria-label]="sharedWith()">
    @for (person of team; track person.id) {
    <durusu-avatar [imageUrl]="person.photo">{{ person.name | avatarInitials }}</durusu-avatar>
    }
    <button
        #more="avatarGroupOverflow"
        type="button"
        avatarGroupOverflow
        [attr.aria-label]="more.count() + ' more reviewers'"
        [menuTriggerFor]="hidden"
    >
        +{{ more.count() }}
    </button>
</durusu-avatar-group>
```

- The group styles it, sizes it to the first avatar, places it after the avatars wherever you write it, and hides it while nothing is hidden, `showOverflow` is off, or the layout is a pair.
- Its name is yours. "+3" alone does not say what is counted or what it opens; development warns of a "+N" named by its count alone.
- `count()`, a signal, fills it. What it opens lists the people from your own data: the ones past `maxVisible`.
- It draws a state layer in its text colour on hover, focus and press, and a `2px` `primary` focus ring. It shows the pressed state while `aria-expanded="true"`.
- If it hides while focused, focus moves to the group rather than dropping to the page.
- It must be a direct child; wrapped, it stays hidden, the decorative "+N" stays, and development warns.

Exported as `avatarGroupOverflow`.

## Configuration

```ts
providers: [provideAvatarGroupConfig({ maxVisible: 3, layout: 'grid' })];
```

| `AvatarGroupConfig` | Default                        |
| ------------------- | ------------------------------ |
| `layout`            | `'stack'`                      |
| `maxVisible`        | `4`; at least 1, or `Infinity` |
| `showOverflow`      | `true`                         |

Set it at bootstrap, or in a component's `providers` for its part of the page. A group's own inputs win. The avatars' size, colour and shape come from `provideAvatarConfig()`.

## Theming

```scss
@use '@durusu/ui' as durusu;

.roster {
    @include durusu.avatar-group-overrides(
        (
            overlap: 0.875rem,
            ring-width: 3px,
            pair-scale: 0.65
        )
    );
}
```

An unknown token fails the build and lists the valid ones.

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

"+N" takes its size, type and radius from the avatar's tokens (`<size>-size`, `<size>-font`, `border-radius`, `square-border-radius`), so theming the avatars themes it too. Its state layer reads the system's `opacity-hover` (hover and focus) and `opacity-press` over 80ms.

All styles sit in `@layer durusu.components`, so unlayered app CSS and Tailwind utilities win without `!important`.

## Accessibility

- **A group is skipped until named;** named, it is a `group`. Its avatars stay decorative either way.
- **The group's own "+N" is hidden.** Yours is a control, and you name it.
- **Focus is kept.** A focused "+N" that hides moves focus to the group, with the focus indicator forced on, and the group stops being focusable once focus leaves.
- **Forced colours:** "+N" is outlined, and its focus ring uses `Highlight`.

## Files

| File                        | What it holds                        |
| --------------------------- | ------------------------------------ |
| `avatar-group.ts`           | `AvatarGroup`, `AvatarGroupOverflow` |
| `avatar-group.html`         | The group's template                 |
| `avatar-group-config.ts`    | `provideAvatarGroupConfig()`         |
| `avatar-group-types.ts`     | `AvatarGroupLayout`                  |
| `avatar-group-errors.ts`    | Development warnings                 |
| `avatar-group-module.ts`    | `AvatarGroupModule`                  |
| `_avatar-group-tokens.scss` | Tokens                               |
| `_avatar-group-theme.scss`  | `avatar-group-overrides()`           |
| `avatar-group.scss`         | Styles                               |
