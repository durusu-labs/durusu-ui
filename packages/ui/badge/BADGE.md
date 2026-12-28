# Durusu UI — Badge

`@durusu/ui/badge`: a small, static mark for a status, a category or a count. It is
never pressed: something a user presses to filter or choose is a chip.

```ts
import { BadgeComponent, BadgeDirective, formatBadgeCount } from '@durusu/ui/badge';
// or every part at once: the label, its icon, the directive and the `badgeCount` pipe
import { BadgeModule } from '@durusu/ui/badge';
```

A badge comes in two forms:

- **`durusuBadge`**, the `BadgeDirective`, pins a count or a dot to a corner of the element it is on: unread
  messages on an icon button, someone online on an avatar. The badge is decorative, and the
  element's own name, or `badgeDescription`, says what it means.
- **`<durusu-badge>`**, the `BadgeComponent`, is a label in the page, read with the words around it: a
  status, "New", "Pro", a verified mark, a count beside a page's name.

```html
<!-- A count on an icon button. -->
<button
  durusuIconButton
  type="button"
  aria-label="Inbox"
  [durusuBadge]="unread()"
  [badgeDescription]="unread() + ' unread'"
>
  <svg aria-hidden="true">…</svg>
</button>

<!-- A label. -->
<durusu-badge color="success" dot>Paid</durusu-badge>
```

## `[durusuBadge]`: `BadgeDirective`

`exportAs: 'durusuBadge'`

| Input              | Type                            | Default           | Notes                                                                                                     |
| ------------------ | ------------------------------- | ----------------- | --------------------------------------------------------------------------------------------------------- |
| `durusuBadge`      | `BadgeContent`                  | —                 | What the badge shows: a count, a dot, text or a template. See below.                                      |
| `badgeColor`       | `ColorWithNeutral`              | config: `danger`  | `neutral`, `primary`, `secondary`, `tertiary`, `success`, `warning`, `danger` or `info`.                  |
| `badgeAppearance`  | `'tonal' \| 'filled'`           | config: `filled`  | `filled` is a solid fill; `tonal` a soft one.                                                             |
| `badgePosition`    | `'top start' \| 'top end' \| …` | config: `top end` | The corner of the host the badge sits on. Start and end follow the text's direction.                      |
| `badgeMax`         | `number`                        | config: `99`      | The largest count shown as it is. Above it, the count reads `max+`. `Infinity` shows every count in full. |
| `badgeDescription` | `string`                        | —                 | Describes the host while the badge shows, such as "3 unread", read after the host's name.                 |

| Member      | What it does                                                                                                                            |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `measure()` | Measures the host's corner again. It runs on its own; call it for a change the directive cannot see, such as a stylesheet loading late. |

### What it shows

| `durusuBadge`                                                | The badge                                                                                          |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| a number, or digits: `[durusuBadge]="12"`, `durusuBadge="3"` | A count, in the app's locale (`LOCALE_ID`) and capped at `badgeMax`: `99+`. A fraction is dropped. |
| a number below 1, `NaN`, `false`, `null`, `undefined`        | Nothing: the badge hides, so a count of zero needs no `@if`.                                       |
| the bare attribute, `''` or `true`                           | A 8px dot, such as presence.                                                                       |
| other text: `durusuBadge="!"`                                | The text, as it is.                                                                                |
| a `TemplateRef`                                              | The template, drawn inside a round badge, such as an icon.                                         |

```html
<durusu-avatar durusuBadge badgeColor="success" badgePosition="bottom end">AL</durusu-avatar>

<durusu-avatar [durusuBadge]="verified" badgeColor="info" badgePosition="bottom end">GH</durusu-avatar>
<ng-template #verified><svg viewBox="0 0 24 24">…</svg></ng-template>
```

An icon from a template takes the badge's text colour at `icon-size`.

An unknown `badgeColor`, `badgeAppearance` or `badgePosition` is dropped, with a development
warning, and `null` leaves an input at its default.

### Where it sits

The badge is an element the directive adds at the end of its host, so that it is placed against the
host's edge whatever the host's own template does, and nothing inside the host cuts it off. An
element that draws none of its children, such as an `<img>` or an `<input>`, can't hold one, and
development warns: wrap it in a `<span>` with the `durusuBadge`. The host is given `position:
relative`, unless it is positioned some other way.

The badge reaches 4px past the host's corner, so a count overlaps the host and a dot sits
centred on the corner. A count wider than it is tall grows outward from there, away from the host,
so leave it room. A `2px` ring in the surface colour parts it from the host, whatever is under it:
an icon, a photo, a filled button.

On a rounded host, a badge on the corner itself would float in the empty air outside the curve.
The directive measures the corner's radius, capped at half the host's shorter side, and draws the
badge in along the diagonal by `r × (1 − √2/2)`, so it sits on the curve: the edge of a round
avatar, the corner of a rounded tile. It measures again as the host resizes, as its class or style
changes, and as its own `dir` changes. For a change it can't see, such as the page's direction
turning on a host whose corners differ, call `measure()`.

A host drawn larger than its box, such as an avatar with a ring, sets `--duc-badge-host-outset` to
how far its drawing reaches past its box at the corners, and the badge moves out by that much. A
custom host with a ring or a halo can set it the same way.

### A count changing

The badge pops as what it shows changes, and as it appears, in 150ms on
`easing-overshoot`, so a new count catches the eye. It does not pop when it first renders, nor as
it hides. The pop is a CSS animation, and the engine caps its duration when the user prefers
reduced motion or motion is off.

### A disabled host

The badge of a disabled host, `disabled` or `aria-disabled="true"` (but not a busy one, which is
also `aria-busy="true"`), is drawn disabled: an opaque
ground, so the host does not show through, with the badge's fill over it at the disabled fill
opacity, and its text at the disabled text opacity.

### Accessibility

The badge is decorative: it carries `aria-hidden="true"`, so a screen reader never reads a bare
"3". Say what it means in one of two ways:

- **`badgeDescription`**, read after the host's name: "Inbox, 3 unread". The directive adds it to
  the host's `aria-describedby` while the badge shows, and withdraws it while the badge is hidden.
- **The host's own name**, when the count is part of what the control is: `aria-label="Inbox, 3
unread"`. Use `formatBadgeCount()` to write the count as the badge does.

A badge does not announce its count changing. Where a change must be heard as it happens, such as
a message arriving in a chat, announce it from the page with `LiveAnnouncer`.

Inside a button, the badge is a child hidden from assistive technology, so it does not count as
content: an icon button with a badge stays square.

## `<durusu-badge>`: `BadgeComponent`

`exportAs: 'durusuBadge'`

| Input        | Type                  | Default           | Notes                                                                                    |
| ------------ | --------------------- | ----------------- | ---------------------------------------------------------------------------------------- |
| `appearance` | `'tonal' \| 'filled'` | config: `tonal`   | `tonal` is a soft fill; `filled` a solid one.                                            |
| `color`      | `ColorWithNeutral`    | config: `neutral` | `neutral`, `primary`, `secondary`, `tertiary`, `success`, `warning`, `danger` or `info`. |
| `dot`        | `boolean`             | `false`           | A status dot before the text.                                                            |
| `aria-label` | `string`              | —                 | The name of an icon badge with no text of its own: "Verified".                           |

It draws what it is given, exactly as given: one or two words, a count, or an icon. It does not
format or describe its content; the page does, so the wording stays the app's to translate. With no
text, icon or dot there is nothing to draw, and the badge takes no room.

An unknown `color` or `appearance` is dropped, with a development warning. The corner is the
`border-radius` token, a pill by default; change it with `badge-overrides()` (see Theming).

### Icons

`[badgeIcon]` marks an icon inside a label: before the text, or after it with `badgeIcon="end"`,
which can also be bound. An icon is decorative and takes the badge's text colour. An icon-only
badge is an image named by its `aria-label`; development warns when it has none.

```html
<durusu-badge color="info">
  <svg badgeIcon aria-hidden="true">…</svg>
  Synced
</durusu-badge>
<durusu-badge color="primary" aria-label="Verified"><svg badgeIcon>…</svg></durusu-badge>
```

### A count in a label

A count beside a page's name, in a link, is a label. The `badgeCount` pipe formats it
as the directive does, in the app's locale and capped at `99+` unless told otherwise:

```html
<a href="/inbox">Inbox <durusu-badge>{{ unread() | badgeCount }}</durusu-badge></a>
```

The pipe is pure, so it formats again only when the count or the options change. No count, `null`
or `undefined`, gives an empty string, so the badge isn't drawn. Give a count in the text the word
that goes with it, visually hidden if need be: `12<span class="visually-hidden"> unread</span>`.

### Accessibility

- **A label is text.** It is read where it stands, with the words around it.
- **Colour is never the only sign.** The word carries the status and the colour repeats it.

## Colours

Both forms take the same colours, from the design's badge spec:

| colour      | `tonal`                                            | `filled`                                |
| ----------- | -------------------------------------------------- | --------------------------------------- |
| `neutral`   | `surface-subtle`, a wash of the text, `on-surface` | `surface-inverse`, `on-surface-inverse` |
| a role, `X` | `X-container`, `on-X-container`                    | `X`, `on-X`                             |

A dot takes the role itself in either appearance, as it has no text to tell a soft fill apart.
Inside a `filled` label, a status dot takes the label's text colour.

So `color="primary"` is the design's tonal badge, `appearance="filled" color="primary"` its
filled one, `color="success"` its success badge, and `durusuBadge`, filled `danger`, its count.

## Size

A badge has one size. A label is 20px high, with 8px inline padding, in
`label-small`. A `durusuBadge` count is 20px too, with 4px inline padding, and its
dot is 8px.

## Formatting a count in code

`formatBadgeCount()` formats a count for a name or a description built in a component. It can't read
the app's locale, so pass `LOCALE_ID` where it differs from the browser's:

```ts
formatBadgeCount(120); // '99+'
formatBadgeCount(12, { max: 9 }); // '9+'
formatBadgeCount(1284, { compact: true, max: Infinity }); // '1.3K'
formatBadgeCount(42, { locale: 'ar-EG' }); // '٤٢'
```

| Option    | Default       | What it does                                                                                      |
| --------- | ------------- | ------------------------------------------------------------------------------------------------- |
| `max`     | `99`          | The largest count shown as it is. Above it, the count reads `max+`. `Infinity` shows every count. |
| `compact` | `false`       | Shortens a large count: `1.3K` rather than `1,284`.                                               |
| `locale`  | the browser's | The locale whose digits and grouping are used. The pipe's default is the app's `LOCALE_ID`.       |

The pipe takes the same options: `{{ count | badgeCount: { max: 9 } }}`. Each locale and
notation's formatter is built once and kept, so the function is cheap in code too.

## Writing badges

- One or two words, in sentence case, with no punctuation.
- At most one filled label in a row or a card, so the one that matters stands out.
- A status on a plain surface, such as a table cell, keeps its word: `Paid`, not a green dot alone.

## Configuration

One provider configures the labels and the directives. Each key is named after the input it sets
a default for, so the directive's keys carry its `badge` prefix:

```ts
provideBadgeConfig({
  appearance: 'filled',
  badgeColor: 'primary',
  badgeMax: 9
});
```

| Key               | Default   | For                               |
| ----------------- | --------- | --------------------------------- |
| `appearance`      | `tonal`   | `<durusu-badge>`'s `appearance`   |
| `color`           | `neutral` | `<durusu-badge>`'s `color`        |
| `badgeAppearance` | `filled`  | `durusuBadge`'s `badgeAppearance` |
| `badgeColor`      | `danger`  | `durusuBadge`'s `badgeColor`      |
| `badgePosition`   | `top end` | `durusuBadge`'s `badgePosition`   |
| `badgeMax`        | `99`      | `durusuBadge`'s `badgeMax`        |

Set it at bootstrap, or in a component's `providers` for its part of the page. Nested providers
merge over the ones above them, key by key, and an element's own inputs win over both.

## Theming

Tokens are `--duc-badge-*`, set on a scope round the badges, or through `badge-overrides()` from
`@durusu/ui`, which fails the build on an unknown name. The `pinned-*`, `offset`,
`ring-*` and `disabled-*` tokens are the directive's:

```scss
@use '@durusu/ui' as durusu;

.brand-badges {
  @include durusu.badge-overrides(
    (
      border-radius: durusu.token(radius-xs),
      font: durusu.font(label-small, bold)
    )
  );
}
```

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

The badge's styles sit in the `durusu` cascade layer, so an app's own rules and utilities override
them without `!important`.

## Files

| File                 | What it holds                                      |
| -------------------- | -------------------------------------------------- |
| `badge.ts`           | `BadgeComponent`, the `<durusu-badge>` label       |
| `badge-slots.ts`     | `BadgeIcon`                                        |
| `badge-directive.ts` | `BadgeDirective`, the `durusuBadge` directive      |
| `badge-count.ts`     | `formatBadgeCount()`, `BadgeCountPipe`             |
| `badge-template.ts`  | Draws a `durusuBadge`'s template                   |
| `badge-config.ts`    | `provideBadgeConfig()`                             |
| `badge-types.ts`     | `BadgeAppearance`, `BadgePosition`, `BadgeContent` |
| `badge-errors.ts`    | Development warnings and errors                    |
| `badge-module.ts`    | `BadgeModule`                                      |
| `_badge-tokens.scss` | Tokens                                             |
| `_badge-theme.scss`  | `badge-overrides()`                                |
| `badge.scss`         | Styles                                             |
