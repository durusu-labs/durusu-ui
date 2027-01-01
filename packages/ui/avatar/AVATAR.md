# Durusu UI — Avatar

`@durusu/ui/avatar`: a picture of a person or a thing. `<durusu-avatar>` draws their photo, or, until there is one, what it is given: initials, an icon, an emoji. Given nothing, it draws a placeholder figure. To overlap avatars, lay them on a grid or pair them, see [AVATAR_GROUP.md](../avatar-group/AVATAR_GROUP.md).

```ts
import { Avatar, AvatarInitialsPipe, formatAvatarInitials } from '@durusu/ui/avatar';
// or the avatar and the `avatarInitials` pipe at once
import { AvatarModule } from '@durusu/ui/avatar';
```

An avatar is decorative. It almost always sits beside the person's name, in a list row, a comment or a card's header, or inside a button that is named. So it is skipped by assistive technology, and the name is read once, not twice. Like the badge, it draws and the page says what it means: it holds no names, no status words and no announcements, so the wording and its translation stay with the app.

```html
<!-- The usual place: the name beside it says who it is. -->
<durusu-avatar [imageUrl]="user.photo" status="online"
    >{{ user.name | avatarInitials }}</durusu-avatar
>
<span>{{ user.name }}, online</span>

<!-- Standing alone: named. -->
<durusu-avatar [imageUrl]="user.photo" [aria-label]="'Assigned to ' + user.name">
    {{ user.name | avatarInitials }}
</durusu-avatar>
```

## `<durusu-avatar>`

| Input            | Default                | What it does                                                                               |
| ---------------- | ---------------------- | ------------------------------------------------------------------------------------------ |
| `imageUrl`       | none                   | The photo. Its content shows if it loads slowly or fails; a new URL tries again.           |
| `imageLoading`   | `'lazy'`               | The image's `loading` attribute, set before its `src`, so that a lazy image waits.         |
| `color`          | config: `'primary'`    | `'neutral'`, or a colour role, drawn on the role's container.                              |
| `size`           | group, then config     | `small`, `medium` or `large`: 2, 2.5 and 3rem.                                             |
| `shape`          | config: `'circle'`     | `circle` for a person; `square`, at `radius-lg`, for a team, a project or an organisation. |
| `ring`           | `false`                | A decorative ring. For progress, see [Rings](#rings).                                      |
| `status`         | none                   | `online`, `away`, `busy`, `do-not-disturb` or `offline`: a dot on a corner, decorative.    |
| `statusPosition` | config: `'bottom-end'` | The status's corner: `top-start`, `top-end`, `bottom-start` or `bottom-end`.               |
| `aria-label`     | none                   | The name of an avatar that stands alone. Named, it is one image; unnamed, it is skipped.   |

Every input but `ring` takes `null` as unset, so a profile with a missing field binds as it is. A blank `imageUrl` is no photo and a blank `aria-label` no name. A word an input doesn't know is dropped, with a warning in development.

| Output       | Emits                                                    |
| ------------ | -------------------------------------------------------- |
| `imageError` | The image's `error` event. The avatar draws its content. |

`resolvedSize()` and `resolvedShape()`, signals, are the size and shape it is drawn at. Exported as `durusuAvatar`.

### What it draws

The avatar's content, anything placed inside it, is what it draws while there is no photo:

```html
<durusu-avatar>SC</durusu-avatar>
<durusu-avatar color="tertiary"><svg viewBox="0 0 24 24">…</svg></durusu-avatar>
<durusu-avatar color="success">🦊</durusu-avatar>
<durusu-avatar color="neutral" />
```

1. **The image**, once `imageUrl` has loaded. It fades in over the content in 150ms, and the content is then hidden, so that a logo with a transparent ground shows the avatar's background through it, never the initials.
2. **The content**, while the image loads, when it fails, and when there is none. While the image loads, the content waits 300ms (`fallback-delay`) before it shows, so that a cached or quick photo appears on its own, with no initials painted first. Text is drawn as given; an `<svg>`, a `durusu-icon` or a `.duc-icon` is sized as an icon.
3. **A placeholder figure**, with no content at all, or only spaces: the empty state most apps show before a photo is uploaded.

The avatar draws its content as given. It does not cut text short or second-guess it, so a single CJK character, a team's code or an emoji work as well as initials. Its text is 12, 14 or 16px by size, whatever the page's type scale, so two initials always fit.

### Colour

A colour role draws the avatar tonal: on the role's container, with its on-container text. `primary` is the default. `neutral` is a `surface-strong` wash with `on-surface` text, the ground most apps show for someone with no photo. In a stacked group, a neutral avatar's wash is laid over an opaque surface disc, so the avatar beneath never shows through.

### Initials

The `avatarInitials` pipe, in a template, and `formatAvatarInitials()`, in code, take a name's first and last words' first characters, upper-cased, two at most: "Sarah Connor" is "SC", "Plato" is "P". An aside in brackets is left out, and so is the punctuation that a word starts with.

```ts
formatAvatarInitials('Sarah Connor'); // 'SC'
formatAvatarInitials('Ébène Ngô'); // 'ÉN'
formatAvatarInitials('Sarah Connor (she/her)'); // 'SC'
formatAvatarInitials('ilker iz', { locale: 'tr' }); // 'İİ'
formatAvatarInitials(''); // '', so the avatar draws its placeholder
```

```html
{{ user.name | avatarInitials }} {{ user.name | avatarInitials: 'tr' }}
```

The pipe is pure: it splits a name again only when the name changes. It splits text as a reader sees it, with `Intl.Segmenter`, so a letter written with a combining accent, a joined emoji or a flag is never cut in half. Pass a `locale` for its upper case; unset, the browser's.

### Status

`status` draws a 10px dot centred on a corner's curve, ringed `2px` in the surface to part it from the photo. `online` is `success`, `away` `warning`, `busy` and `do-not-disturb` `danger`, and `offline` `outline`. `offline` is hollow and `do-not-disturb` carries a bar, so they differ by shape as well as colour. It is decorative: say the status in the text beside the avatar ("Amina Yusuf, online"), or in the name of the button it sits in.

### Badges

Put `durusuBadge` on an avatar to pin a count or a dot to one of its corners, on the curve. See [BADGE.md](../badge/BADGE.md).

```html
<durusu-avatar [imageUrl]="ada.photo" [durusuBadge]="mentions" [badgeMax]="9">AL</durusu-avatar>

<durusu-avatar color="tertiary" [durusuBadge]="verified" badgePosition="bottom-end" badgeColor="info">
    GH
</durusu-avatar>
<ng-template #verified><svg viewBox="0 0 24 24">…</svg></ng-template>
```

A badge paints over the status on the same corner; give them different corners.

### Rings

`ring` draws a ring, such as for a new story, a live stream or the person speaking in a call: an outline `ring-offset` out, in `ring-color`, so the avatar's box is unchanged. It is decorative: say what it means in words too.

The ring reaches `ring-offset + ring-width` past the avatar's box: leave room. The status and a `durusuBadge` move out to the ring's edge: the avatar publishes how far as `--duc-badge-host-outset`, which the badge reads.

### Loading and progress

The avatar shows no progress of its own:

- **While a profile loads**, draw a `<durusu-skeleton>` in the avatar's place, the size of the avatar it stands in for, with text lines for the name beside it:

  ```html
  @if (person(); as person) {
      <durusu-avatar [imageUrl]="person.photo">{{ person.name | avatarInitials }}</durusu-avatar>
  } @else {
      <durusu-skeleton shape="circle" width="40" />
  }
  ```

- **While a new photo uploads**, show it where it is chosen: the button that saves it is busy, and a large file shows a `<durusu-progress-bar>` under the preview. The avatar takes the new photo once it is saved, and fades it in.
- **How complete a profile is** is a measure, not a wait: show it beside the profile with a `<durusu-meter>` or a `<durusu-circular-meter>`, not as a ring.

### In a button or a link

An avatar is never pressed itself. To make one interactive, put it in a `<button>` or an `<a>`, and name the control. The control draws the state layer and a `primary` focus ring at `radius-full`:

```html
<button type="button" aria-label="Account, Ada Lovelace" [menuTriggerFor]="account">
    <durusu-avatar size="small" [imageUrl]="ada.photo">AL</durusu-avatar>
</button>
```

To change a photo, the whole avatar is the button, with a decorative pencil pinned to the button, so that the target is the avatar's size rather than the pencil's:

```html
<button
    type="button"
    aria-label="Change photo"
    [durusuBadge]="pencil"
    badgePosition="bottom-end"
    badgeColor="primary"
    (click)="pick()"
>
    <durusu-avatar size="large" [imageUrl]="photo()">AL</durusu-avatar>
</button>
<ng-template #pencil><svg viewBox="0 0 24 24">…</svg></ng-template>
```

Where one avatar needs two actions, such as opening a profile and changing the photo, place a second button beside it, not on it: a button inside a button is not valid HTML, and a control on the avatar's corner is too small a target.

## Accessibility

- **Unnamed, an avatar is skipped.** Its drawing carries `aria-hidden="true"`, and the image `alt=""`. The name beside it, or the control's name, says who it is, once.
- **Named, it is one image.** `aria-label` goes on the drawing with `role="img"`; its text inside is not read. Name only an avatar that stands alone.
- **Never alone in an unnamed control.** An avatar alone in a button or a link leaves the control with no name; development warns, and the fix is the control's `aria-label`.
- **The status and badges are decorative.** Say them in words: "Online" beside the name, or "Account, Ada Lovelace, 3 new mentions" as the control's name. The dot's colour alone is never enough.
- **Announcing a change.** Nothing on an avatar announces itself. Where a change must be heard, such as someone coming online in a call, announce it from the page with `LiveAnnouncer`.
- **Forced colours:** statuses keep distinct system colours and shapes, and rings use `Highlight`. `prefers-contrast: more` outlines the avatar without changing its size.

## Configuration

```ts
providers: [provideAvatarConfig({ size: 'small', color: 'neutral', shape: 'square' })];
```

| `AvatarConfig`   | Default        |
| ---------------- | -------------- |
| `color`          | `'primary'`    |
| `size`           | `'medium'`     |
| `shape`          | `'circle'`     |
| `statusPosition` | `'bottom-end'` |

Set it at bootstrap, or in a component's `providers` for its part of the page. Nested providers merge over the ones above them, and an avatar's own inputs win over both.

## Theming

```scss
@use '@durusu/ui' as durusu;

.roster {
    @include durusu.avatar-overrides(
        (
            square-border-radius: durusu.token(radius-md),
            ring-width: 3px,
            status-online-color: durusu.token(info)
        )
    );
}
```

An unknown token fails the build and lists the valid ones.

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

`<size>` is `small`, `medium` or `large`. Status colours do not follow `color`: a busy dot is the same on every avatar. The avatar group reads the size tokens too, so that its "+N" matches the avatars beside it.

All styles sit in `@layer durusu.components`, so unlayered app CSS and Tailwind utilities win without `!important`.

## With Tailwind

With `@durusu/ui/tailwind` loaded, every utility resolves to a Durusu token.

**Style what is around it with utilities.** Rows, cards and wrappers are yours:

```html
<li class="flex items-center gap-3 p-2">
    <durusu-avatar [imageUrl]="user.photo" status="online"
        >{{ user.name | avatarInitials }}</durusu-avatar
    >
    <span class="type-title-small">{{ user.name }}</span>
</li>
```

**Reach the avatar through its tokens.** Its drawing, ring and status take no classes; set its tokens as arbitrary properties on it or an ancestor: `[--duc-avatar-ring-width:3px]`.

**Prefer inputs to classes.** `shape` sets the radius the content, the ring and the corners follow; a `rounded-*` utility rounds only the box, leaving the status and the ring on the circle. Likewise `size` over `size-*` and `color` over `bg-*`.

## Files

| File                  | What it holds                                                                 |
| --------------------- | ----------------------------------------------------------------------------- |
| `avatar.ts`           | `Avatar`                                                                      |
| `avatar.html`         | Its template                                                                  |
| `avatar-initials.ts`  | `formatAvatarInitials()`, `AvatarInitialsPipe`                                |
| `avatar-config.ts`    | `provideAvatarConfig()`                                                       |
| `avatar-types.ts`     | Sizes, shapes, colours, statuses, status corners, the group's injection token |
| `avatar-errors.ts`    | Development warnings                                                          |
| `avatar-module.ts`    | `AvatarModule`                                                                |
| `_avatar-tokens.scss` | Tokens                                                                        |
| `_avatar-theme.scss`  | `avatar-overrides()`                                                          |
| `avatar.scss`         | Styles                                                                        |
