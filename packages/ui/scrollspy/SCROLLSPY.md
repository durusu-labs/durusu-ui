# Durusu UI — Scrollspy

An "On this page" list of links to the sections of long content, that marks the section being read. The list has a rail down its inline-start edge, and the current link's segment of the rail, the indicator, slides from link to link as the reader moves on. Following a link scrolls to its section, below any sticky header, and moves focus to the section's heading.

You provide the markup: a `<nav>` with a name, a list, and real links. The scrollspy lays the list out, draws the rail and the indicator, and colours the links.

```ts
import { ScrollspyModule } from '@durusu/ui/scrollspy';
```

```html
<nav aria-labelledby="toc-title">
    <p id="toc-title">On this page</p>
    <ul durusuScrollspy>
        <li><a href="#install" scrollspyItem>Install</a></li>
        <li><a href="#usage" scrollspyItem>Usage</a></li>
        <li><a href="#api" scrollspyItem>API</a></li>
    </ul>
</nav>

<section id="install"><h2>Install</h2>…</section>
<section id="usage"><h2>Usage</h2>…</section>
<section id="api"><h2>API</h2>…</section>
```

`ScrollspyModule` brings `durusuScrollspy` and `scrollspyItem`; both are standalone too. `exportAs: 'durusuScrollspy'` and `'scrollspyItem'`.

Put `durusuScrollspy` on the list, or on the `<nav>` when the links are its direct children. The rail runs from the first link's top to the last link's bottom, so a title above the list stays clear of it.

## Anatomy

| Part      |                                                                                                                                                                |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| list      | The element with `durusuScrollspy`, `12rem` wide or as wide as its place if that is less. The rail, `2px` of `outline-subtle`, runs down its inline-start edge |
| link      | Each `scrollspyItem`: medium `label-small` in `on-surface-muted`, padded 8px by 16px. Under the pointer it turns `on-surface`; current, `primary`              |
| indicator | The current link's segment of the rail, in `primary`. It slides along the rail in 250ms on `easing-move`                                                       |

## Which section is current

The **activation line** runs across the container 4rem below its top, or below `offset`. The current section is the last whose top has passed above the line; above the first, none. Scrolled to the very end, the last section is current once it shows, however short: it may never reach the line.

Put the id on the section or on its heading: its top is what crosses the line. Sections are found by id anywhere in the document at each reckoning, so a section rendered later is picked up when it appears, and they are taken in document order, whatever order the links are in.

It reckons once a frame while the container scrolls, and when the container, the list or a section changes size, through the CDK's `SharedResizeObserver`.

`activationLine` moves the line: pixels as a number, or a length in `px`, `rem` or `%` of the visible height below `offset`.

```html
<ul durusuScrollspy activationLine="30%">…</ul>
```

## Two levels

A list inside the list is the second level: its links start 16px further in, and the rail and indicator stay on the outer edge. Show two levels at most; a deeper link warns in development.

```html
<ul durusuScrollspy>
    <li>
        <a href="#api" scrollspyItem>API</a>
        <ul>
            <li><a href="#inputs" scrollspyItem>Inputs</a></li>
            <li><a href="#outputs" scrollspyItem>Outputs</a></li>
        </ul>
    </li>
</ul>
```

## What scrolls

By default the page. For anything else, give it to `container`:

```html
<!-- An element that scrolls. -->
<ul durusuScrollspy [container]="notes">…</ul>
<div #notes class="notes" tabindex="0" role="region" aria-label="Release notes">…</div>

<!-- A scroll area: its viewport. -->
<ul durusuScrollspy [container]="article">…</ul>
<durusu-scroll-area #article="durusuScrollArea" aria-label="Handbook">…</durusu-scroll-area>
```

`container` takes an `HTMLElement`, anything with a `viewport` element (the scroll area), or `null` for the page.

On a page that scrolls itself, keep the list in view beside the content with `position: sticky`, and leave it out when the page has fewer than three sections.

## Under a sticky header

Set `offset` to the header's height in pixels. The line is measured below it, and a section scrolled to stops just under it. A section's own CSS `scroll-margin-top` is added, as the browser adds it for an anchor. If the header's height changes, measure it and bind it:

```html
<ul durusuScrollspy [container]="page" [offset]="headerHeight()">…</ul>
```

## Following a link

A click on a `scrollspyItem`, or Enter on it, is handled by the scrollspy instead of the browser:

- the section is scrolled to the top, below `offset` and its scroll margin: smoothly, or at once when motion is reduced or off;
- it is current at once, and stays so for the whole scroll, so that the sections passed on the way don't flash by in the links. The reader's next scroll hands it back to the line;
- focus moves to the section's heading: the element with the id when it is a heading, else the first heading in it, else the section. It is given `tabindex="-1"` if it can't take focus already, so the keyboard carries on from there, as from an anchor;
- `#id` is written to the address with `history.replaceState`, with no history entry added, unless `updateHash` is off.

A click with a modifier key, to open it in a new tab or window, is left to the browser, as is a link to an id not on the page.

## Inputs, outputs and members

`Scrollspy`, `[durusuScrollspy]`, on the list:

| Input            |                                                                                                   |
| ---------------- | ------------------------------------------------------------------------------------------------- |
| `container`      | What scrolls: an element, a scroll area, or `null`, the page                                      |
| `activationLine` | How far below `offset` a section becomes current: pixels, or `px`, `rem` or `%`. Config, `'4rem'` |
| `offset`         | Pixels a sticky header covers at the top. A negative value is dropped with a warning. Config, `0` |
| `updateHash`     | Whether following a link writes `#id` to the address. Config, `true`                              |

| Output         |                                                                      |
| -------------- | -------------------------------------------------------------------- |
| `activeChange` | The current section's id, or `null` above the first; once per change |

| Member                                                           |                                                                                                                                                |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `activeId()`                                                     | The current section's id, a read-only signal                                                                                                   |
| `scrollTo(id, behavior?)`, `scrollTo(id, { behavior?, focus? })` | Scrolls a section in as a link does and makes it current; `false` if no element has the id. Focus moves to its heading only with `focus: true` |
| `refresh()`                                                      | Reckons the current section, and measures the links, now rather than on the next frame                                                         |

`ScrollspyItem`, `[scrollspyItem]`, on each link:

|                 |                                                                        |
| --------------- | ---------------------------------------------------------------------- |
| `scrollspyItem` | The id of its section. Empty on `<a href="#id">`, the id in the `href` |
| `sectionId()`   | The id it spies on                                                     |
| `active()`      | Whether its section is current                                         |
| `level()`       | `1`, or `2` in a list inside the list                                  |

## Accessibility

- The current link has `aria-current="location"`.
- Use a `<nav>` with a name, such as "On this page", by `aria-label` or `aria-labelledby`, and real links, `<a href="#id">`: they work before the app has started and with scripting off, open in a new tab, and are announced as links.
- Following a link moves focus to the section's heading, so the next Tab goes on from there and a screen reader starts reading it.
- Keyboard focus on a link is a 2px `primary` ring, inside the link.
- An element that scrolls, given as `container`, needs to be reachable by the keyboard to be scrolled by it: `tabindex="0"` with a role and a name, as in the examples, or a `durusu-scroll-area`, which does this itself.
- Motion is the system's: with reduced or disabled motion, a link jumps rather than glides, and the indicator moves without sliding.
- In forced colours the rail is `GrayText`, the indicator `Highlight`, and the current link is underlined, rather than told apart by hue.

In development mode it warns, once each, for a link to an id not on the page, for a link that names no section, for a link nested deeper than two levels, and for an `activationLine` it can't measure.

## Configuration

```ts
providers: [provideScrollspyConfig({ offset: 64, activationLine: '30%' })];
```

| Config, `provideScrollspyConfig()` | Default  |
| ---------------------------------- | -------- |
| `activationLine`                   | `'4rem'` |
| `offset`                           | `0`      |
| `updateHash`                       | `true`   |

## Theming

```scss
.docs-toc {
    @include durusu.scrollspy-overrides((
        rail-width: 3px,
        indicator-background-color: durusu.token(tertiary),
        active-link-text-color: durusu.token(tertiary)
    ));
}
```

The mixin sets tokens for its scope: put the class on the list or an element around it. A name it does not know fails the build. Without Sass, set `--duc-scrollspy-<name>`. The styles are in `@layer durusu.components`, so your own styles win without a fight.

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

Stable classes: `duc-scrollspy`, `--indicator` (a link is current and shown), `--sliding` (the indicator is moving from one link to another); `duc-scrollspy__link`, `--active`, `--nested`.
