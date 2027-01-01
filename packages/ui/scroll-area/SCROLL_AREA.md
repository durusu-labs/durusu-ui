# Scroll area

A scroll container with thin, themed scrollbars. The content scrolls natively, by wheel, touch, keys and momentum, and the scroll area draws its scrollbars over it, alike on every platform. The browser's own scrollbars are hidden. Everything but the drawn bars is the browser's own scrolling.

Use it where native scrollbars would break the layout or the look: panels, code blocks, chat logs, side navigation. The page itself keeps its native scrollbar. The scrollable components (select, combobox, autocomplete, listbox, menu, dialog, drawer) draw thin native scrollbars instead, in the same colours, from the shared `scrollbar` tokens.

```ts
import { ScrollAreaModule } from '@durusu/ui/scroll-area';
```

```html
<durusu-scroll-area class="h-80" aria-label="Order history">
    @for (order of orders; track order.id) { <app-order [order]="order" /> }
</durusu-scroll-area>
```

`ScrollAreaModule` brings `durusu-scroll-area`, which is standalone too. Its `exportAs` is `durusuScrollArea`.

## Anatomy

| Part      |                                                                                                                                                                                                         |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Viewport  | The native scroller, `.duc-scroll-area__viewport`. It is what the keyboard, screen readers and `aria-label` reach.                                                                                      |
| Content   | A block around what you put inside, `.duc-scroll-area__content`. Text wraps at the viewport's width; wider content overflows sideways.                                                                  |
| Scrollbar | A lane along the end edge, or the bottom edge, drawn only on an axis that overflows.                                                                                                                    |
| Thumb     | The draggable bar in the lane: 6px thick, 4px in from its edge and from the ends of the edge, `radius-full`, at least 32px long, `outline`, and `on-surface-muted` under the pointer and while dragged. |
| Corner    | Where two scrollbars meet. Neither bar runs into it.                                                                                                                                                    |

The track is `transparent`, so the thumb shows alone. A wheel turned over a bar scrolls the content, and a hidden bar lets a press through to the content under it, such as a tap on a touch screen. The bars fade in and out in 150ms.

## Sizing it

Give it a height for vertical scrolling and a width for horizontal scrolling, by CSS: `height`, `max-height`, a grid track, or a flex item with room. A `max-height` is a ceiling: a short list takes only its own room, and a long one stops growing and scrolls. The host lays its viewport out as a flex column's one item, so it fills whatever height it is given, an overlay panel's `max-height` included.

The thumb is as long as the share of the content in view, and never shorter than `thumb-min-length`. For a row that scrolls sideways, lay the row out yourself inside it, with `display: flex` and `inline-size: max-content`.

## Inputs, outputs and members

| Input                           | Default           |                                                                                                                                                                                                         |
| ------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `visibility`                    | config, `'hover'` | When the scrollbars show. `hover`: under the pointer, with focus inside, and while it scrolls. `scroll`: only while it scrolls. `always`. A held thumb or button keeps them, wherever the pointer goes. |
| `hideDelay`                     | config, `600`     | Delay before the bars fade out once scrolling stops, in milliseconds or as text, such as `'1s'`.                                                                                                        |
| `showShadows`                   | config, `false`   | Whether a shadow marks each edge with more content beyond it.                                                                                                                                           |
| `stickToBottom`                 | `false`           | Whether it stays at the bottom as content is added there, while it is at the bottom, as a chat or a log does. Scrolled up, or turned on while elsewhere, it stays where it is put.                      |
| `bottomThreshold`               | config, `48`      | Distance in pixels from the bottom at which `reachedBottom` emits.                                                                                                                                      |
| `focusable`                     | config, `true`    | Whether it is a tab stop while it scrolls and holds nothing Tab can reach. See Accessibility.                                                                                                           |
| `scrollButtons`                 | config, `'none'`  | Step buttons at each end of each bar: `none`, `always`, or `hover`, shown while the pointer is on the bar. The attribute alone is `always`.                                                             |
| `trackPress`                    | config, `'jump'`  | What a press on a track does. `jump`: the thumb jumps under the pointer, to be dragged on. `page`: a page towards the pointer, repeating while held.                                                    |
| `aria-label`, `aria-labelledby` | none              | Names it, and makes it a `region`.                                                                                                                                                                      |

| Output          |                                                                                                                                                                                                                                                                                                                                    |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `reachedBottom` | Emits when the bottom comes within `bottomThreshold`, because it was scrolled there or the content is too short to scroll. It emits once each time the bottom arrives, and again as content grows while still too short to scroll: load the next page there, unless one is on its way, or enable what waits on reading to the end. |

| Member                                                |                                                                                                                                                                                                         |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `position()`                                          | A signal: `{ atTop, atBottom, atStart, atEnd }`, with logical inline edges. A "Back to top" or "Latest messages" button reads it.                                                                       |
| `scrollToTop(behavior?)`, `scrollToBottom(behavior?)` | Scrolls to either end. `'smooth'` glides.                                                                                                                                                               |
| `scrollIntoView(element, { block?, behavior? })`      | Scrolls an element inside into view, moving this scroll area only, never the page or a scroller around it. `block` is the native option, `'nearest'` by default; sideways it moves as little as needed. |
| `scrollTo(options)`                                   | As the element's own, plus the base's logical edges: `{ bottom: 0 }`, `{ start: 0 }`, `{ end: 0 }`, right to left included.                                                                             |
| `scrollBy(options)`                                   | As the element's own.                                                                                                                                                                                   |
| `measureScrollOffset(edge)`                           | How far it is from an edge: `top`, `bottom`, `start`, `end`, `left` or `right`.                                                                                                                         |
| `elementScrolled()`                                   | Listeners called on each of its scrolls, as the base's `Scrollable` gives them.                                                                                                                         |
| `viewport`                                            | The element that scrolls, for an `IntersectionObserver` root or a library that needs one.                                                                                                               |

An element's own `scrollIntoView()` works too, but it also scrolls the page and every scroller around it. Give a heading `scroll-margin-block-start` to keep it clear of the top.

## Step buttons and paging

The wheel, touch and the keyboard scroll in small steps. A pointer without a wheel has only the bars: a head pointer, eye tracking, mouse keys, some trackballs. Dragging a thumb is the hardest motion for an unsteady hand, and over long content a pixel of track is many lines. Two settings give that pointer small steps:

```html
<durusu-scroll-area aria-label="Audit trail" scrollButtons trackPress="page">…</durusu-scroll-area>
```

- `scrollButtons` draws a button at each end of each bar, as a Windows scrollbar has. A press scrolls `scrollStep`, 40px. Held, it repeats after `repeatDelay`, 400ms, every `repeatInterval`, 50ms, until it is let go or reaches the edge. At its edge, a button is drawn disabled and does nothing. The thumb is `buttons-scrollbar-size` thick with buttons, so the lane is wide enough to aim at, and the buttons take their room at its ends.
- `scrollButtons="hover"` keeps the buttons' room but shows them only while the pointer is on their bar or on them, as Windows 11 draws its own. On a device without hover, they show with the bar.
- `trackPress="page"` makes a press on the track move seven eighths of the viewport towards the pointer. Held, it repeats until the thumb is under the pointer, following the pointer along the track and never turning back, as the platforms' own bars do.

Both are off by default, as on macOS and in Windows 11's default bars. Turn them on for one scroll area, or for an app whose people need them:

```ts
providers: [provideScrollAreaConfig({ scrollButtons: 'always', trackPress: 'page' })];
```

Pressing a button or the track never takes focus. The buttons are `aria-hidden`, as the bars are: the keyboard and assistive technology scroll the viewport itself.

The default buttons are 16 by 20 pixels, about the size of the platforms' own. WCAG 2.5.8 asks 24 by 24 pixels of a control that an author draws. For the people who need the buttons most, make them that size:

```scss
.large-targets {
    @include durusu.scroll-area-overrides(
        (
            buttons-scrollbar-size: 16px,
            button-size: 24px,
            button-icon-size: 10px
        )
    );
}
```

## A virtual list inside

The scroll area is the base's `VirtualScrollable`, and provides itself as one. A `durusu-virtual-scroll-viewport` inside it scrolls with its viewport, under its scrollbars, rather than as a scroller of its own. The shadows, `stickToBottom`, `reachedBottom` and `position()` work for a list of a million rows as for ten.

## Accessibility

- The viewport is what scrolls, so the keyboard, screen readers and assistive scrolling use the browser's own behaviour. The drawn scrollbars are `aria-hidden`, for the pointer alone.
- While it scrolls and holds nothing Tab can reach, it is a tab stop (`tabindex="0"`), so the arrow keys, Page Up, Page Down, Home and End scroll it. Its focus ring is a 2px `primary` ring inside its edge. When its content has links, buttons or inputs, those are the tab stops, and focusing one scrolls it into view. Set `focusable` to `false` for a scroll area inside a widget that has keys of its own.
- Name every scroll area that is a tab stop, with `aria-label` or `aria-labelledby`. A named scroll area is a `region` that screen readers list. In development, a tab stop with no name is warned of.
- In right-to-left text, the vertical bar is on the left, a horizontal thumb starts on the right, and a press on the track is measured from the right.
- In forced colours, the drawn scrollbars and shadows are hidden and the system's own scrollbars come back, in its colours.
- The fades follow the system's motion settings, reduced and disabled included.

## Configuration

```ts
providers: [provideScrollAreaConfig({ visibility: 'always', showShadows: true })];
```

| Config, `provideScrollAreaConfig()` | Default             |
| ----------------------------------- | ------------------- |
| `visibility`                        | `'hover'`           |
| `hideDelay`                         | `600`, milliseconds |
| `showShadows`                       | `false`             |
| `focusable`                         | `true`              |
| `bottomThreshold`                   | `48`, pixels        |
| `scrollButtons`                     | `'none'`            |
| `trackPress`                        | `'jump'`            |
| `scrollStep`                        | `40`, pixels        |
| `repeatDelay`                       | `400`, milliseconds |
| `repeatInterval`                    | `50`, milliseconds  |

## Theming

```scss
.sidebar {
    @include durusu.scroll-area-overrides(
        (
            scrollbar-size: 4px,
            thumb-color: durusu.token(primary)
        )
    );
}
```

The mixin sets the tokens of the scroll areas inside its selector: put the class on an element around the scroll area, not on the scroll area itself. An unknown name fails the build. Without Sass, set `--duc-scroll-area-<name>`.

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

The lane that takes the pointer is the thumb with `scrollbar-inset` on both sides: 14px by default. The thumb's size, inset and colours default to the shared scrollbar tokens, so a scroll area's bars match the native scrollbars of the other components and `scrollbar-overrides()` changes both at once.

Stable classes: `duc-scroll-area`, with `--always`, `--scroll`, `--scrolling`, `--dragging`, `--buttons`, `--buttons-hover`, `--holding`, `--shadows`, `--more-top`, `--more-bottom`, `--more-start`, `--more-end`; `__viewport`; `__content`; `__shadow` with `--top`, `--bottom`, `--start`, `--end`; `__scrollbar` with `--vertical`, `--horizontal`, `--active`; `__thumb`; `__button` with `--up`, `--down`, `--start`, `--end`, `--active` while held, and `--disabled` at its edge.
