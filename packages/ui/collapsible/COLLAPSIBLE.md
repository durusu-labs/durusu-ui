# Durusu UI — Collapsible

The headless primitive that shows and hides one region, under a button of yours: a "Show advanced options" in a form, a sidebar's section, "Details" under a summary. It is the accordion's panel without its header, as the WAI-ARIA disclosure pattern has it. The accordion and the vertical stepper's panels move the same way.

```ts
import { CollapsibleModule } from '@durusu/ui/collapsible';
```

```html
<button durusuButton="text" [collapsibleTriggerFor]="advanced">
    <span>{{ advanced.expanded() ? 'Hide' : 'Show' }} advanced options</span>
    <durusu-icon collapsibleIcon name="chevron-down" />
</button>
<durusu-collapsible #advanced="durusuCollapsible">…</durusu-collapsible>
```

`CollapsibleModule` brings:

- `durusu-collapsible` (`Collapsible`);
- the trigger, `[collapsibleTriggerFor]` (`CollapsibleTrigger`);
- a trigger's icon, `[collapsibleIcon]` (`CollapsibleIcon`);
- lazy content, `ng-template[collapsibleContent]` (`CollapsibleContent`).

Each is standalone too. `exportAs`: `durusuCollapsible` and `collapsibleTrigger`.

The trigger's label says what will appear, and changes once it is open: "Show advanced options", then "Hide advanced options". Do not hide required form fields in it.

## The collapsible

| Input        |                 |                                                                                                                                                       |
| ------------ | --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `expanded`   | `false`         | Whether it is open. The attribute alone opens it; `[(expanded)]` is two-way.                                                                          |
| `disabled`   | `false`         | Its triggers can't open or close it. Its binding still can.                                                                                           |
| `hiddenMode` | `'until-found'` | How it is hidden once closed. `until-found`: find in page reaches its text, and opens it. `hidden`: out of reach, for what must be opened on purpose. |
| `id`         | made            | Its ID, which its triggers' `aria-controls` names.                                                                                                    |

| Output                         |                                                                                             |
| ------------------------------ | ------------------------------------------------------------------------------------------- |
| `expandedChange`               | It opened or closed, by a trigger, find in page or code. The return half of `[(expanded)]`. |
| `opened`, `closed`             | It started to open or close.                                                                |
| `afterExpand`, `afterCollapse` | It has finished moving: at full height, or hidden.                                          |

| Member                          |                                                   |
| ------------------------------- | ------------------------------------------------- |
| `open()`, `close()`, `toggle()` | Unless it is disabled.                            |
| `expanded()`                    | Whether it is open.                               |
| `state()`                       | `'open'` or `'closed'`, as its `data-state` says. |
| `id()`                          | The ID in effect.                                 |

It draws nothing of its own: no ground, no padding, no line. What it holds is yours. Give it a `role` and a name when it should be a landmark.

## The trigger

`[collapsibleTriggerFor]="panel"`, on a `button`, any button. It says `aria-expanded` and `aria-controls`, and toggles its collapsible on click; Enter and Space are the button's own, and toggle it once however long they are held.

- **Several triggers** may open one collapsible: a "Filters" button above it, a "Done" inside it.
- **In a form**, a `button` with no `type` is given `type="button"`, so that it never submits the form. A `type` of yours is kept.
- **Disabled**, its collapsible's triggers are `aria-disabled`, and stay in the tab order, so that they can be found and read.
- **Not a button**, it still toggles on click, but the keyboard can't reach it, so a warning says so in development.

`[collapsibleIcon]` in a trigger, any icon, turns 180° while its collapsible is open. It is hidden from assistive technology: `aria-expanded` already says whether it is open. Outside a trigger, nothing turns it, and a warning says so in development.

## Content

**Projected content** is created at once, and stays in the page, inert and hidden while closed. Find in page reaches it there.

**Lazy content**, `<ng-template collapsibleContent>`, is created the first time it opens, and kept after, so that what was typed in it stays. Use it for content that is costly, or that fetches what it shows: start the request from `(opened)`. Content not created yet can't be found by find in page.

## Styling by its state

The collapsible and each of its triggers carry `data-state="open"` or `"closed"`, from the moment a change starts. Style a trigger, an icon of your own, or what is around them by it.

```scss
.faq__trigger[data-state='open'] {
    background: var(--durusu-sys-primary-container);
}

[data-state='open'] .plus__upright {
    rotate: 90deg;
}
```

## Accessibility

- The trigger says `aria-expanded` and `aria-controls`.
- Closed, the collapsible is `inert` at once, then `hidden="until-found"` once it has finished closing: out of the tab order and the accessibility tree, and found by find in page, which opens it. `hiddenMode="hidden"` keeps it out of find in page's reach.
- Focus inside it as it closes goes back to the trigger last pressed, or to its first trigger, of those outside it: a "Done" inside it goes inert too.

## Motion

Its height animates from `0` to its content's by its grid row, `0fr` to `1fr`, whatever its content is, while its content fades in. A trigger's `[collapsibleIcon]` turns with it. This is the disclosure core's, `@durusu/base/disclosure`.

- **Opening** takes `expand-duration` (250ms), **closing** `collapse-duration` (200ms), both on `easing` (`easing-move`). The fade takes `content-fade-duration` (150ms).
- **Reduced or disabled motion** drops the durations to nearly nothing, and `afterExpand` or `afterCollapse` comes at once.
- **At first** nothing moves: a collapsible open on load is drawn open, its triggers' icons turned, and no event fires.
- **While it moves** it clips its content. Open and at rest it clips nothing, so focus rings and shadows at its edges show whole.
- **The end** is its `transitionend`, or a timer at its duration and a short grace when the event never comes, as in a hidden tab. Each change settles once.

## Theming

Only its motion is themed. Write the overrides on a container: they reach the collapsibles in it.

```scss
@use '@durusu/ui' as durusu;

.sidebar {
    @include durusu.collapsible-overrides(
        (
            expand-duration: durusu.token(duration-150),
            collapse-duration: durusu.token(duration-150)
        )
    );
}
```

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

An unknown token fails the build.
