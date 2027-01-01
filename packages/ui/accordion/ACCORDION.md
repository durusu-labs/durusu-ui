# Durusu UI — Accordion

A stack of headers that each reveal a panel. Each header is a button inside a heading, as the WAI-ARIA accordion pattern has it. One item is open at a time, or several with `multiple`, and the arrow keys move between the headers. A closed panel is `hidden="until-found"`, so the browser's find in page reaches its text and opens the item to show it.

```ts
import { AccordionModule } from '@durusu/ui/accordion';
```

```html
<durusu-accordion>
    <durusu-accordion-item label="How long does shipping take?" expanded>
        Orders placed before 14:00 leave the same working day…
    </durusu-accordion-item>
    <durusu-accordion-item label="Can I return something?">
        Yes, within 30 days…
    </durusu-accordion-item>
</durusu-accordion>
```

`AccordionModule` brings:

- `durusu-accordion` (`Accordion`) and `durusu-accordion-item` (`AccordionItem`);
- the header parts `[accordionTitle]`, `[accordionDescription]`, `[accordionIcon]` and `[accordionMeta]`;
- lazy content, `ng-template[accordionContent]`;
- a custom toggle, `ng-template[accordionToggle]`;
- the actions row, `durusu-accordion-actions`.

Each is standalone too. `exportAs`: `durusuAccordion` and `durusuAccordionItem`.

Use an accordion for content people need some of, not all of. Do not hide required form fields in it, and keep the headers to short noun phrases.

## One or several

By default one item is open at a time: opening one closes the others, even a disabled one. That is the accordion's rule, not a user's choice that `disabled` guards.

`multiple` lets any number be open. `openAll()` opens every item that can be opened; in a single accordion it opens none. `closeAll()` closes every item that can be closed.

Items can start open with `expanded`. In a single accordion, only the first of them stays open. An item opened later, by its own `[expanded]` or by arriving open, closes the one before it, and turning `multiple` off keeps the first open item.

## Which are open, bound

`[(value)]` names the open items by their `value`, or by their index from 0 when they have none. It is the open item, or `null`; with `multiple`, the list of open items, in the items' order. Bind it to keep the reader's place, or to open a section from a link. Start it at `null` or `[]`; left unbound, the items' own `expanded` inputs say which are open. A key that no item has yet waits for it, as when the items load later, until the user opens or closes another. An index follows its item when others are added or removed.

```html
<durusu-accordion [(value)]="section" [collapsible]="false">
    <durusu-accordion-item value="profile" label="Profile">…</durusu-accordion-item>
    <durusu-accordion-item value="privacy" label="Privacy">…</durusu-accordion-item>
</durusu-accordion>
```

`[collapsible]="false"` keeps one item open, as a settings page's sections: the last open item's header no longer closes it, and says so with `aria-disabled`. Opening another item still closes it in a single accordion, and `closeAll()` leaves it open.

## The accordion

| Input            |                                                                                                      |
| ---------------- | ---------------------------------------------------------------------------------------------------- |
| `multiple`       | Whether several items can be open at once. Defaults to the config's, `false`.                        |
| `value`          | Which items are open, two-way. See above.                                                            |
| `collapsible`    | Whether the last open item can be closed. Defaults to `true`.                                        |
| `disabled`       | Disables every item.                                                                                 |
| `togglePosition` | `before` the title or `after` it. Defaults to the config's, `after`.                                 |
| `headingLevel`   | 1 to 6. Defaults to the config's, 3. A value out of range is clamped, with a warning in development. |
| `showToggle`     | Whether the items draw their chevron. Defaults to the config's, `true`.                              |

| Member                    |                                                                          |
| ------------------------- | ------------------------------------------------------------------------ |
| `items()`                 | Its own items, in order. The items of a nested accordion are that one's. |
| `expandedItems()`         | The items that are open.                                                 |
| `openAll()`, `closeAll()` | As above.                                                                |

## Items

| Input         |                                                                                      |
| ------------- | ------------------------------------------------------------------------------------ |
| `expanded`    | Whether it is open. The attribute alone opens it; `[(expanded)]` is two-way.         |
| `label`       | The title, as plain text.                                                            |
| `description` | A line under the title, as plain text.                                               |
| `disabled`    | The user can't open or close it. See Accessibility.                                  |
| `showToggle`  | Whether this item draws its chevron. Defaults to the accordion's, then the config's. |
| `value`       | Its key in the accordion's `[(value)]`. Defaults to its index.                       |

| Output                         |                                                                                             |
| ------------------------------ | ------------------------------------------------------------------------------------------- |
| `expandedChange`               | It opened or closed, by the user, its accordion or code. The return half of `[(expanded)]`. |
| `opened`, `closed`             | It started to open or close.                                                                |
| `afterExpand`, `afterCollapse` | Its panel has finished moving: at full height, or hidden.                                   |

| Member                          |                                                                                                         |
| ------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `open()`, `close()`, `toggle()` | Unless it is disabled. `close()` also leaves the one open item of an accordion that is not collapsible. |
| `focus()`                       | Focuses its header.                                                                                     |
| `expanded()`                    | Whether it is open.                                                                                     |

**Alone**, an item is a disclosure: a "Show advanced options" in a form, or "Details" under a summary. It needs no accordion, and its panel is a region. For a panel under a trigger of your own, with no header drawn, use `durusu-collapsible`.

## The header

```html
<durusu-accordion-item>
    <durusu-icon accordionIcon name="lock" />
    <span accordionTitle>Security <durusu-badge>New</durusu-badge></span>
    <span accordionDescription>Password and two-step sign-in</span>
    <durusu-badge accordionMeta color="warning">1 to review</durusu-badge>
    …
</durusu-accordion-item>
```

In order: an icon, the title and the line under it, the meta at the end, then the chevron.

- **The meta** carries what the item holds, so that the page reads well closed: a count of filters chosen, a status, a total.
- **Plain text** goes in `label` and `description`; the part directives are for rich content.
- **Everything in the header is its button's name.** Keep it short, and put no control in it: a button inside a button can't be reached.

## Content

**Projected content** is created at once, and stays in the page, inert and hidden while closed. Find in page reaches it there.

**Lazy content**, `<ng-template accordionContent>`, is created the first time the item opens, and kept after, so that what was typed in it stays. Use it for content that is costly, or that fetches what it shows: start the request from `(opened)`. Content not created yet can't be found by find in page.

**`durusu-accordion-actions`** is a row of buttons under the content, parted from it by a line, at the end: "Continue", "Save", "Buy again".

## Motion

The panel opens by its grid row, from `0fr` to `1fr`, so it animates to its content's height, whatever that is, while its content fades in. The chevron turns 180° with it. This is the disclosure core's, `@durusu/base/disclosure`, which the collapsible and the vertical stepper share.

- **Duration and easing** are `transition-duration` (250ms) and `transition-easing` (`easing-move`). The fade takes `content-fade-duration` (150ms).
- **Reduced or disabled motion** drops the durations to nothing, and `afterExpand` or `afterCollapse` comes at once.
- **At first** nothing moves: an item open on load is drawn open, and no event fires.
- **While it moves** the panel clips its content. Open and at rest it clips nothing, so focus rings and shadows at its edges show whole.
- **The end** is the panel's `transitionend`, or a timer at its duration and a short grace when the event never comes, as in a hidden tab. Each change settles once.

## Appearance

The accordion has one look, flush: no frame and no ground of its own, only `outline-subtle` lines between its items. It sits in a sidebar, a card or a page that frames it. To give it a ground, set `background-color`; to frame it, put it in a container that draws one. A header is 3rem tall, with 16px inline padding, a semibold `title-medium` title in `on-surface` and the chevron in `on-surface-muted`. The panel is `body-medium` in `on-surface-muted`, padded `8px 16px 16px`.

`togglePosition="before"` puts the chevron before the title, as a tree's: it points to the text's end, and down once open. In right-to-left text it points left.

`[showToggle]="false"` draws none, for headers whose look says enough.

## A custom toggle

`<ng-template accordionToggle>` replaces the chevron with a toggle of your own, such as a plus that becomes a minus.

```html
<durusu-accordion>
    <ng-template accordionToggle let-open>
        <svg class="sign" [class.sign--open]="open" viewBox="0 0 24 24">
            <path d="M5 12h14" />
            <path class="sign__upright" d="M12 5v14" />
        </svg>
    </ng-template>
    <durusu-accordion-item label="What is included?">…</durusu-accordion-item>
</durusu-accordion>
```

```scss
@use '@durusu/ui' as durusu;

.sign__upright {
    transform-origin: center;
    transition: rotate durusu.token(duration-250) durusu.token(easing-move);
}

.sign--open .sign__upright {
    rotate: 90deg;
}
```

- **Where.** As a direct child of an accordion, it serves every item; as a direct child of an item, that item only, and an item's own wins. A nested accordion does not take its parent's.
- **Context.** `AccordionToggleContext`: `$implicit` and `expanded`, whether the item is open, and `disabled`. Read them with `let-open`, `let-expanded="expanded"` or `let-disabled="disabled"`.
- **Behaviour is yours.** The built-in turn applies to the chevron only, so the template draws each state itself, and moves between them as it likes.
- **What stays.** The toggle's place, `togglePosition` included, its `toggle-size` (as a least width, so a word can be wider) and `toggle-color`, and `aria-hidden`: the header's `aria-expanded` already says whether the item is open, so put no text there that a reader needs. `[showToggle]="false"` still draws none.

Lines part an accordion's own items: write them as its children, in an `@for` or not, but not in wrappers.

## Keyboard

As the WAI-ARIA accordion pattern. Each header is a tab stop.

| Key          |                                                                                             |
| ------------ | ------------------------------------------------------------------------------------------- |
| Enter, Space | Open or close the item, once however long the key is held.                                  |
| ↓, ↑         | The next and previous header, wrapping. Disabled headers are reached, so they can be found. |
| Home, End    | The first and last header.                                                                  |
| Tab          | Through the headers and into an open panel, in the page's order.                            |

The arrows act only on the accordion's own headers. They move nothing inside a panel, nor from one accordion into another nested in it.

**Closing with focus inside** a panel moves the focus to its header, so that it is not lost as the panel goes inert.

## Nesting

An accordion in an item's panel has its own items, its own one-or-several and its own arrows. Give it a deeper `headingLevel`.

An item written in another item's panel, with no accordion of its own around it, joins none: it is alone, a disclosure.

## Accessibility

- **Heading and button.** Each header is a `button` in a `role="heading"` at `headingLevel`, 3 by default, so the headers sit in the page's outline: set it to one below the heading the accordion is under. The button has `aria-expanded` and `aria-controls`.
- **Region.** The panel is a `region` labelled by its header while an accordion has six items or fewer. With more, the role is dropped, as the WAI-ARIA pattern advises, and each panel is still labelled: a page of landmarks helps no one.
- **Closed panels** are `inert` at once, then `hidden="until-found"` once closed. They are out of the tab order and the accessibility tree, and still found by find in page. A browser without `until-found` hides them as `hidden`.
- **Disabled** headers stay in the tab order, with `aria-disabled="true"`, so that they can be found and read. Their parts are at `opacity-disabled-content`, with no state layer; their focus ring is not faded.
- **Focus** is a 2px `primary` ring inside the header.
- **Forced colours.** The focus ring is `Highlight`, the lines `CanvasText`, a disabled header `GrayText`.

## Configuration

```ts
providers: [provideAccordionConfig({ multiple: true, togglePosition: 'before' })];
```

| Config, `provideAccordionConfig()` | Default   |
| ---------------------------------- | --------- |
| `multiple`                         | `false`   |
| `togglePosition`                   | `'after'` |
| `headingLevel`                     | `3`       |
| `showToggle`                       | `true`    |

An accordion's inputs win over the config, and an item's `showToggle` over both.

## Theming

```scss
.help-centre {
    @include durusu.accordion-overrides((
        background-color: durusu.token(surface-subtle),
        divider-color: durusu.token(outline),
        toggle-color: durusu.token(primary)
    ));
}
```

The mixin sets tokens for the accordions inside its scope: put its class on an element around them, not on the accordion itself, which it does not reach. An item alone is its own accordion to the mixin. A name it does not know fails the build. Without Sass, set `--duc-accordion-<name>`.

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

Stable classes:

- `duc-accordion`, with `--multiple` and `--disabled`;
- `duc-accordion-item`, with `--expanded`, `--settled`, open and at rest, `--disabled`, `--toggle-before`, `--no-toggle` and `--static`, set until it is laid out;
- `__heading`, `__header`, `__icon`, `__text`, `__title`, `__description`, `__meta`, `__toggle`, with `--chevron` or `--custom`;
- `__region`, `__body`, `__content`, `__actions`.
