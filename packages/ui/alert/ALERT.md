# Durusu UI — Alert

A message in the page about the state of a task or a section: a status icon, a short title, one sentence of detail, and optionally actions and a dismiss button. It stays in the flow of the page and never takes over.

```html
@if (renewalDue()) {
  <durusu-alert color="warning" dismissible (dismissed)="renewalDue.set(false)">
    <h3 alertTitle>Warning: your plan renews in 3 days</h3>
    The card ending 4242 expires before then.
    <div alertActions position="end">
      <button durusuButton="filled" size="small" type="button" (click)="updateCard()">Update card</button>
      <button durusuButton="outlined" size="small" type="button" alertDismiss>Remind me tomorrow</button>
    </div>
  </durusu-alert>
}
```

```ts
import { AlertModule } from '@durusu/ui/alert';
// or one by one:
import { Alert, AlertActions, AlertDismiss, AlertIcon, AlertTitle } from '@durusu/ui/alert';
```

## Alert, dialog or toast

Pick by what the message needs:

| Need                                                            | Use                                                              |
| --------------------------------------------------------------- | ---------------------------------------------------------------- |
| A message beside what it is about, for as long as it is true    | The alert                                                        |
| A decision before the user can go on, as "Delete this project?" | A dialog opened with `role: 'alertdialog'` (`@durusu/ui/dialog`) |
| A passing notice about something that just happened             | The toast                                                        |
| Status text on a plain surface: a field message, a table cell   | The status role as text colour, not an alert                     |

The browser's `window.alert()` and the "alerts" of other platforms are modal: in Durusu that is a
dialog, never an alert.

Place an alert at the top of the section it concerns, full width. Keep it to one sentence: what
happened, and what to do.

## Presence

The alert's presence is its owner's. Put it in an `@if` or a `@for`, and remove it on `(dismissed)`: the dismiss button and `alertDismiss` ask, and the owner decides. The alert animates in and out as the owner adds and removes it.

When the user dismisses an alert, its dismiss button goes with it, and focus would drop to the page. Move it somewhere that makes sense: the next alert in a list, or the heading of the section the alert sat in. The examples show both.

## Inputs

Unset inputs take their value from `provideAlertConfig()`, and the dismiss button's name from `provideAlertLabels()`, then the defaults.

| Input          | Default                        | Notes                                                                                                                                                                   |
| -------------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `color`        | `'neutral'`                    | `info`, `success`, `warning` or `danger`, each with its own icon; or `neutral`, for a message that is neither good nor bad news, with the info icon.                    |
| `appearance`   | `'tonal'`                      | `tonal`: the status's container and its content colour. `outlined`: the surface, with an edge and an icon in the status's colour. `filled`: a solid fill, for a banner. |
| `icon`         | `true`                         | Whether to show the colour's icon, or a projected `alertIcon`.                                                                                                          |
| `dismissible`  | `false`                        | Whether to show a dismiss button.                                                                                                                                       |
| `dismissLabel` | labels' `dismiss`, `'Dismiss'` | The dismiss button's accessible name. Say what it dismisses where several alerts share a page.                                                                          |
| `live`         | `'auto'`                       | How it is announced; see Accessibility.                                                                                                                                 |

| Output      | Notes                                        |
| ----------- | -------------------------------------------- |
| `dismissed` | Emits when the user dismisses it: remove it. |

`dismiss()` does what the dismiss button does. The alert's `exportAs` is `durusuAlert`.

```ts
provideAlertConfig({ appearance: 'outlined' });
provideAlertLabels({ dismiss: 'Close' });
```

## Parts

| Directive      | Notes                                                                                                                                                                                                              |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `alertTitle`   | The heading. Put it on the element the page's outline calls for, an `<h2>` or an `<h3>`, or a `<strong>` where the alert is no section of its own. Optional.                                                       |
| `alertActions` | Buttons and links: small, `filled` for the main action and `outlined` for another. `position`: `below` the content (default), or at the `end` of its row, wrapping under it when the alert is too narrow for both. |
| `alertDismiss` | Dismisses the alert when clicked, as the dismiss button does. Sets `type="button"`, so it never submits a form.                                                                                                    |
| `alertIcon`    | Replaces the colour's icon: an `<svg>`, an image or an icon font, drawn at the icon's size.                                                                                                                        |

Anything else is the content: text, paragraphs, a list, links. The title always comes first, then the content, then the actions, whatever order they are written in.

### Buttons

An action has to look like a button, not like the text around it: make the main one `filled` and another one `outlined`. A `text` button has the content's colour and nothing else, so it reads as more text.

Buttons take the alert's colours. A filled button is the status's colour, and in a filled alert the two swap. Outlined, text and icon buttons take the content colour, and so does every button's focus ring. A button given its own `color` keeps it. The dismiss button is the button system's small icon button.

### Alignment

The icon and the dismiss button centre on the first line, the title's or else the text's. The dismiss button mirrors the icon: its cross is drawn at the icon's size, and its middle is as far from the end as the icon's is from the start, in an alert with no icon too. The button's larger hit area reaches into the padding, not into the content, and keeps the same room above it and beside it.

## Accessibility

`live` decides how the alert is announced:

| `live`      | Role      | Use                                                                                  |
| ----------- | --------- | ------------------------------------------------------------------------------------ |
| `auto`      | by colour | `alert` for `danger`, which interrupts; `status` for the rest, which waits its turn. |
| `assertive` | `alert`   | Interrupt, whatever the colour.                                                      |
| `polite`    | `status`  | Wait, whatever the colour.                                                           |
| `off`       | none      | Not announced: present when the page loads, or announced another way.                |

A live region is announced when its content changes, not when it is there on load. So:

- A message present when the page loads, such as a site banner, needs no live region: set `live="off"`.
- An alert added later with `role="alert"` is announced. One added with `role="status"` is not, by every screen reader. For a message that must be heard, put it in a live region already on the page and set `live="off"` on the alert. For a passing notification, use the toast.

A form's error summary is heard by moving focus to it. Give it `tabindex="-1"` and `live="off"`, focus it after a failed submit, and link each problem to its field.

The icon is hidden from assistive technology. Every status has its own icon and a word in the title, so the colour never carries it alone: say the status in the title, or start the text with it.

The dismiss button is a real button, named by `dismissLabel`. Under forced colours, every appearance keeps its edge; with `prefers-contrast: more`, every appearance draws one in the text colour. In print, the actions and the dismiss button are hidden.

## Colour

| Appearance | Ground                                         | Text                                          | Icon                                   | Edge                          |
| ---------- | ---------------------------------------------- | --------------------------------------------- | -------------------------------------- | ----------------------------- |
| `tonal`    | `<status>-container`; neutral `surface-subtle` | `on-<status>-container`; neutral `on-surface` | `<status>`; neutral `on-surface`       | none                          |
| `outlined` | `surface`                                      | `on-surface`                                  | `<status>`; neutral `on-surface-muted` | `<status>`; neutral `outline` |
| `filled`   | `<status>`; neutral `surface-inverse`          | `on-<status>`; neutral `on-surface-inverse`   | as the text                            | none                          |

A filled neutral alert is the inverse surface: dark on a light page and light on a dark one.

## Size

The alert has no size. It is padded 10px above and below and 12px at the sides, with 8px between the icon, the text and the dismiss button. One line of text makes it 40px tall. Roomier or tighter alerts set the `padding` and `gap` tokens.

## Theming

Tokens restyle one alert or many, from a class or a theme:

```scss
.brand-alert {
  --duc-alert-border-radius: var(--durusu-sys-radius-2xl);
  --duc-alert-padding: 16px;
}
```

```scss
@use '@durusu/ui' as durusu;

.brand {
  @include durusu.alert-overrides((border-radius: 0, padding: 16px));
}
```

`alert-overrides()` fails the build on a token that does not exist.

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

Each status's colour tokens are set on its modifier class, `.duc-alert--warning`, and win over the same tokens set on `.duc-alert`. Override a status's colours on its class:

```scss
.promo.duc-alert--info {
  --duc-alert-outlined-border-color: var(--durusu-sys-tertiary);
}
```

## Motion

An alert fades in and out on its own, and the space it takes opens and closes around it. How that space moves depends on its parent:

- **In flow** (a block parent, alerts spaced by margins): entering, its height and margins open from zero and it fades in over the last part; leaving, it fades first and its height and margins close after. The page after it follows. Overflow is clipped only while its height moves.
- **In a grid or a flex box**: its place is a cell or a line with a `gap` to its neighbours, and the `gap` goes only with the element, so closing its height would end in a jump. Instead it keeps its place while it fades in or out, and its neighbours glide to their new places, by `translate`, so their own transforms are untouched. The container's height glides too, so the page after it follows.

Both directions take 200ms. The room and the neighbours settle on `easing-move`; the alert's own fades take `easing-enter` and `easing-exit`. Heights and places are measured and moved in pixels with the Web Animations API, so the motion is the same in every browser, and a motion begun during another takes over from where it had got to.

Motion is for news arriving on the page, not for the page itself:

- Alerts rendered before the page's content is first painted are there from the start, without motion, so the page does not shift as it loads.
- Alerts entering together are measured together and then moved together, so a page of them is laid out once, not once per alert.
- An alert leaving while the page is hidden is removed at once.
- An animation ending inside the alert's content does not end its leave early.

The durations are system tokens, so reduced motion shortens them and disabled motion skips them, and the alert is removed at once.

## In a toast

A toast hosts alerts and owns their presence and their announcement. It provides `DURUSU_EMBEDDED_ALERT` as `true`, and the alerts inside then neither animate on their own nor declare a live region.
