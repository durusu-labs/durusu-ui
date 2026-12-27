# Ripple

`@durusu/ui/ripple`: an optional press ripple. A press grows a circle from where it
landed, holds it while pressed, and fades it on release.

```ts
import { provideRippleConfig, Ripple, RippleService } from '@durusu/ui/ripple';
```

The ripple is an addition, never the only sign of a press: each component's hover and press tints
show the state with or without it. It is **off by default**.

## Turning it on

One switch for the whole app. Every component that supports a ripple, and every `durusuRipple`,
follows it.

```ts
bootstrapApplication(App, {
    providers: [provideRippleConfig({ enabled: true })]
});
```

To change it while the app runs, such as from a settings page:

```ts
const ripples = inject(RippleService);
ripples.enabled(); // a signal
ripples.setEnabled(false);
```

While ripples are off, nothing is paid for them: no host carries the ripple attribute, no listener
is added to the document, and the ripple's stylesheet is not loaded.

## Components that support it

| Component                                                                                                                                      | Ripples                                          |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `durusuButton`, `durusuIconButton`, `durusuFab`                                                                                                | From the press; an icon-only one from its middle |
| Everything built on them: split button, paginator, toolbar, carousel and photo viewer controls, dialog and drawer close buttons, alert dismiss | As the button                                    |
| `durusuToggleButton`, alone or in a group                                                                                                      | From the press                                   |
| `menuItem` (menus and context menus)                                                                                                           | Across the row                                   |
| Tabs: a tab group's tabs, `tabLink`                                                                                                            | Behind the label, under the indicator            |
| `durusu-option`: listbox, select, combobox, autocomplete, picklist, the calendar's month and year lists                                        | Across the row                                   |
| Treeview rows, and the treeselect's tree                                                                                                       | Across the row                                   |
| Calendar days (datepicker)                                                                                                                     | From the day's middle                            |
| `sidebarItem`                                                                                                                                  | Across the row                                   |

Controls that draw their own mark leave the ripple out: checkbox, radio, toggle switch, slider,
rating and radial slider show a press in their halo or state layer, as the design spec draws them. Chips,
accordion and collapsible headers, stepper headers, list rows and links leave it out too; put
`durusuRipple` on your own element where you want one.

## On your own elements

```html
<button type="button" class="tile" durusuRipple>Open the report</button>
<button type="button" class="avatar-button" durusuRipple rippleCentered>…</button>
```

| Input            | Default | What it does                                                |
| ---------------- | ------- | ----------------------------------------------------------- |
| `rippleDisabled` | `false` | No ripple on this host, even while ripples are on.          |
| `rippleCentered` | `false` | Grow from the middle rather than from where it was pressed. |

`durusuRipple` follows the app's switch like the components do: while ripples are off, it does
nothing.

A host becomes a containing block and a stacking context (`position: relative` and
`isolation: isolate`, at zero specificity, so a host positioned some other way keeps its own). Its
ripples are drawn in one layer, added as the host's last child on its first press and kept, over
the host's background and under its content, so text and icons stay crisp. The layer takes the host's rounding and is
clipped to it: a round host ripples round.

### For component authors

A component of your own supports the ripple the way the library's do: bind the mode that
`injectRippleMode()` gives to `RIPPLE_ATTRIBUTE`.

```ts
@Component({
    host: { '[attr.data-duc-ripple]': '_rippleMode()' }
})
export class Tile {
    protected readonly _rippleMode = injectRippleMode({ centered: false });
}
```

## What a press does

A press draws a circle that spreads, holds and fades:

- **Spreads from the press.** A circle starts at nothing where the pointer landed and grows to
  reach the host's farthest corner in 225ms, on the deceleration curve
  `cubic-bezier(0, 0, 0.2, 1)`: fast at first, settling as it reaches the edges.
- **Held, then faded.** While the press is held the circle stays at full size. Once released, and
  once it has grown, it fades out in 150ms.
- **Seen whole.** A quick tap grows fully before it fades. The growth is timed from the frame that
  first draws it, so a press whose own handler keeps the page busy still spreads before it fades.
- **One circle per press.** A new press starts a new circle while the last one fades, so quick
  presses overlap rather than cut each other off. While held, only the newest stays, and a host
  shows eight at most.
- **Where it was pressed.** The circle is placed as a share of its host, so a host that is scaled
  or zoomed ripples under the pointer.
- **Always let go.** A press that opens a context menu, starts a drag or ends in another window
  never tells the page it was released. The ripple fades all the same.
- **Mouse, touch and pen** all get the same spread.
- **Touch** waits a moment before it ripples. A finger that moves first, or a page that scrolls
  under it, is scrolling, so nothing ripples. A tap shorter than the wait still ripples.
- **Keys.** Space on a focused host ripples it from the middle until Space is let go or focus
  leaves; Enter presses and releases. A key in a field inside a host, or typed while composing
  text, ripples nothing. Focus itself never ripples: the focus ring shows it.
- **Skipped.** A host that is disabled, `aria-disabled="true"`, inside an `aria-disabled` row or
  inside `inert` takes no ripple, nor does a busy button, a secondary mouse button or a screen
  reader's simulated press. A press goes to the nearest host only, and a press on a control
  inside a host, such as a button, link or field in a row, is that control's: the row stays still.

## Motion

With reduced motion, the circle does not spread: it fades in at full size in 100ms and fades out
in 100ms. With animations off for
the app (`provideMotionConfig({ animationsDisabled: true })` or the noop animations module), it
shows while held and goes at once. In forced colours and in print it is hidden, since the system's own
styles show the press.

## Colour

A ripple is its host's content colour, `currentColor`, at `opacity-press`: dark on a light surface,
light on a filled button. While ripples are on, the ripple is the press: a
supported component keeps its hover tint while pressed and does not darken as a whole, so the
spreading circle is what is seen.

```scss
@use '@durusu/ui' as durusu;

.brand {
    @include durusu.ripple-overrides(
        (
            color: color-mix(in oklab, var(--durusu-sys-primary) 24%, transparent)
        )
    );
}
```

The overrides go on the scope itself, and every host under it takes them. See
[TOKENS.md](./TOKENS.md) for every token.

## Config

`provideRippleConfig()` takes:

| Option          | Default | What it does                                                    |
| --------------- | ------- | --------------------------------------------------------------- |
| `enabled`       | `false` | Whether ripples are drawn.                                      |
| `enterDuration` | `225`   | Time in ms a ripple spreads for.                                |
| `exitDuration`  | `150`   | Time in ms a ripple fades for, after release.                   |
| `touchDelay`    | `75`    | Wait in ms before a touch ripples, to tell a tap from a scroll. |

Ripples are drawn for the whole page at once, so only the application's own providers are read.
Set the config at bootstrap.

## How it works

One set of passive listeners on the document, added only while ripples are on, serves every ripple
on the page. A press finds the nearest element marked `data-duc-ripple` and adds a circle to that
host's layer, placed where the press began and sized to reach the farthest corner. The stylesheet
draws the rest, with keyframe animations of `transform` and `opacity`, which start as the circle is
added and which the browser runs without laying out or repainting the page. A press reads the
layer's box once, before writing anything, so no press forces a layout. A circle is removed once
it has faded. Nothing is held per host, so a host removed mid-press simply goes with its layer.
Where two apps on one page both have ripples on, a press is drawn once.
