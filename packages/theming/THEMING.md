# Theming

> **Define once, compile to CSS, let the browser do the rest.**

`@durusu/theming`, the theming engine of `@durusu/theming`, gives every Durusu component its colours, type, shape and motion as
`--durusu-sys-*` custom properties. You pick a palette, or give your brand colour to `ng generate @durusu/ui:theme`, and
the engine works out every colour role in both modes, checked for contrast. Every token is listed in [TOKENS.md](./TOKENS.md).

---

## Install

The engine is the `@durusu/theming` package, and the components of `@durusu/ui` depend on it:

```sh
npm install @durusu/theming
```

In an Angular app, `ng add` installs it and sets the first theme up:

```sh
ng add @durusu/ui
```

`ng add` asks for a primary colour, a palette name such as `violet` or your brand colour such as
`#0b5fff`, and sets up the first theme: at the top of `styles.scss` in a Sass app, or as a CSS file
in the `styles` of `angular.json` otherwise.

Its Sass API is the package's own entry point, `@durusu/theming`; its files live in `theming/`.

Then pick one of the two starts below. Both give the same tokens.

### With Sass

Add two lines to `src/styles.scss`:

```scss
@use '@durusu/theming' as durusu;

@include durusu.theme((color: (primary: durusu.$violet)));
```

That is the whole setup: every token, light and dark mode, the reduced motion switch and the
cascade layers. The same module gives `token()`, the palette variables, the utility classes and
every component's overrides mixin.

### With plain CSS

Add one file to the `styles` of `angular.json`, or import it from any stylesheet:

```json
"styles": ["node_modules/@durusu/theming/css/durusu.css"]
```

`css/durusu.css` is the default theme, on the `cyan` palette. For another palette, load
`css/base.css` and `css/palettes/<name>.css` instead.

---

## Choose your brand

`theme()` takes one map, and `compileTheme()` the same object in TypeScript, where `theme-mode`
is written `themeMode`. A theme is its
colours and its type. Everything else about how a component looks, its corners,
padding, gaps, heights, edges and focus ring, is the component's own, in its own tokens; the
radius scale, the elevation levels and the state layers are fixed system tokens. Change
a system token by name with [`theme-overrides()`](#change-a-token-by-name), and a component's own
token with its overrides mixin, such as `button-overrides()`.

```scss
@include durusu.theme(
    (
        color: (primary: durusu.$orange, surface: durusu.$stone),
        font: (family: (Inter, sans-serif))
    )
);

html {
    @include durusu.button-overrides((border-radius: durusu.token(radius-full)));
}
```

| Key          | Value                                                                                              | Default                                                      |
| ------------ | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `theme-mode` | `system`, `light` or `dark`                                                                        | `system`, which follows the page and then the user's setting |
| `color`      | A map of roles to palettes: `primary`, `secondary`, `tertiary`, `surface`, the statuses and `data` | See the colour table below                                   |
| `font`       | `family`, one font stack for every style, and `weight`, the five weights                           | Figtree; 300 to 700                                          |
| `elevation`  | The shadow of levels 1 to 5: another level or any box shadow                                       | Five levels of contact and diffuse shadow                    |

A font stack is a list of names or one string with commas, and a name of more than one word is
quoted for you. A level cannot take its own shadow, straight or through other levels. A key set to
`null` in Sass, or `undefined` in TypeScript, counts as left out, so a merge can drop a key
without hiding its default.

The colour keys:

| `color` key                            | Value                                                                                        | Default                                  |
| -------------------------------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `primary`                              | A palette, such as `durusu.$orange`, or one [the theme schematic](#your-brand-colour) writes | `$cyan`                                  |
| `secondary`, `tertiary`                | A palette                                                                                    | Derived from `primary`                   |
| `success`, `warning`, `danger`, `info` | A palette                                                                                    | `$emerald`, `$amber`, `$red` and `$blue` |
| `surface`                              | A palette for the surfaces, text and edges                                                   | A faint tint of `primary`                |
| `data`                                 | A list of up to 8 palettes for the data colours, from `data-1` on                            | `primary`, then the engine's order       |

A component's size input chooses among its own heights, and its tokens hold its padding, gaps and
corners. A misspelt key, palette, token, component or component token fails the
build and says what it expected.

Name a palette with its variable, such as `durusu.$orange`. Your editor then offers every
palette as you type and shows each one's seed, and a palette is never mistaken for a CSS colour: a
bare `orange` is one to Sass, so editors put a colour picker on it. A bare colour keyword fails the
build and names the variable to use. The name as a quoted string, `'orange'`, works too, for a
palette chosen in a loop or read from a map.

The palettes are:

| Palette                                       | Hue family                                  |
| --------------------------------------------- | ------------------------------------------- |
| `red`, `orange`, `amber`, `yellow`            | Warm                                        |
| `lime`, `green`, `emerald`, `teal`            | Green                                       |
| `cyan` (the default), `sky`, `blue`, `indigo` | Blue                                        |
| `violet`, `purple`, `fuchsia`, `pink`, `rose` | Purple and pink                             |
| `slate`, `gray`, `zinc`, `stone`              | Grey, for a theme that stays out of the way |

Every palette is a pure hue. The feedback roles are not palettes of their own: the engine gives
`success` the `emerald` palette, `warning` `amber`, `danger` `red` and `info` `blue`, and any of them
can take another palette, such as `(danger: durusu.$rose)`.

Each role is a tonal palette: read at any tone, it keeps one chroma, CAM16's, which
tracks how colourful a colour looks. The palette grows from a seed, the colour you give or a named
palette's 600 step. Changing the mode changes only
the tone, so a role looks as colourful in dark mode as in light mode. The hue is OKLCH's. A single
colour keeps its hue at every tone. A named palette, or one you write out, keeps the seed's hue at
and below the seed, and above it takes the hue of its own lighter steps, because a designed palette
turns as it lightens: amber goes from orange to lemon and red turns pinker, as the light alerts of
every mature library do. A dark container takes the hue of the light one, so a container is one
tint in both modes.

| Slot                   | Light tone     | Dark tone                 | Chroma     |
| ---------------------- | -------------- | ------------------------- | ---------- |
| `primary`              | The seed's own | 80                        | The seed's |
| `on-primary`           | 100 (white)    | 20                        | The seed's |
| `primary-container`    | 90             | 30, in the hue of tone 90 | 36         |
| `on-primary-container` | 10             | 90                        | The seed's |

In light mode `primary` is your colour exactly, wherever white text on it reads at 4.5:1 and it
reads at 3:1 on every surface. Where it doesn't, as with yellow or lime, the engine moves it to the
nearest tone that does, keeping the hue and chroma. Every other slot works the same way: the table
gives the tone it prefers, and contrast picks the final one, so no colour you give can fail.

`secondary` and `tertiary` follow the same table. Unless you give them a colour, `secondary` is
primary's palette at a third of its chroma, and `tertiary` is turned 60° in hue, whichever way keeps
it clear of the feedback colours, at 70% chroma. Their containers take chroma 16 and 24. A
container never takes more chroma than its palette has, so a grey such as `slate` keeps grey
containers. A light container can show less than its number, where sRGB holds no more at tone 90.

The feedback roles are tuned as status colours. Where they differ from the table:

| Slot                   | Light tone     | Dark tone                 | Chroma                                    |
| ---------------------- | -------------- | ------------------------- | ----------------------------------------- |
| `success`              | The seed's own | 70                        | The seed's                                |
| `success-container`    | 96             | 18, in the hue of tone 96 | 16                                        |
| `on-success-container` | 40             | 80                        | The seed's in light mode, 48 in dark mode |

A message sits on a quiet tint of one hue in both modes. Its text is the status colour itself,
deep in light mode and light in dark mode, so `warning` reads orange on a lemon tint. In dark mode
the role sits at tone 70 rather than 80, where red and blue still hold their colour.

In Sass, every colour key takes a palette. Each palette's roles are solved ahead of time by
the engine and shipped in the package, so Sass reads them rather than solving them again, and the
two can never disagree. Every palette passes WCAG AA in both modes, so any mix of them is safe. A
colour that is not a palette fails the build and points to the theme schematic, and a misspelt key
or token fails it too and says what it expected.

### Data colours

`data-1` to `data-8` colour the parts of a chart or a meter group, kinds of data rather than
amounts. Each one reads at 3:1 on every ground, as any mark that carries meaning must. `data-1` is
`primary` itself, so a chart with one part is the brand. The rest follow a fixed order of hues:
blue, pink, lime, emerald, violet, orange, cyan and yellow. Of every order of those eight, it keeps
neighbouring parts, the last and the first too, furthest apart, also for colour-blind readers, in
both modes. Primary takes the place of the one nearest its hue, and the order starts there. In
light mode each sits at its palette's seed tone, and in dark mode at tone 70, as the feedback roles
do, each moving only as far as its contrast needs.

`data` takes your own, from `data-1` on. Each one takes the place of the engine's palette nearest
its hue, and the rest keep their order:

```scss
@include durusu.theme((color: (data: (durusu.$violet, durusu.$amber))));
```

The data colours are for kinds, eight at most, and each one is moved to 3:1 on every ground, so
they are not a ramp: a list of light-to-dark steps comes out at much the same lightness. A scale of
amounts, a two-sided scale or more than eight hues belongs to the chart that draws it: give it your
own colours or a scale function, and restyle a meter group with `meter-group-overrides()`.

The status roles are not data colours, so a red part never reads as a failure by accident. Use
`success` or `danger` only where a part means that. Shades of one measure, such as a heat map, mix
a data colour with the surface: `color-mix(in oklch, var(--durusu-sys-data-1) 40%, var(--durusu-sys-surface))`.

### Your brand colour

A brand colour that is not one of the palettes goes through the theme schematic, which runs the
engine once and writes the result into the app:

```sh
ng generate @durusu/ui:theme --primary=#0b5fff
```

In a Sass app it writes `_brand-theme.scss` next to the global stylesheet: one palette map per
colour, solved just as the shipped palettes are, and a `$theme` config that holds them all. Load it
and pass it to `theme()`:

```scss
@use '@durusu/theming' as durusu;
@use './brand-theme' as brand;

@include durusu.theme(brand.$theme);
```

Each map is a palette like any other, so it mixes with the named ones and the other keys, as in
`durusu.theme((color: (primary: brand.$primary, surface: durusu.$stone), theme-mode: dark))`. In an app without
Sass it writes `brand-theme.css`, the whole theme, which goes in the `styles` of `angular.json` in
place of `css/durusu.css`. Either way the app ships only the colours, and none of the engine.

| Option                                                                                   | Value                                                                      | Default                             |
| ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ----------------------------------- |
| `--primary`                                                                              | Any CSS colour, as a hex, `rgb()`, `hsl()` or `oklch()`, or a palette name | Asked for                           |
| `--secondary`, `--tertiary`, `--surface`, `--success`, `--warning`, `--danger`, `--info` | A colour, as for `--primary`                                               | As in `theme()`                     |
| `--theme-mode`                                                                           | `system`, `light` or `dark`                                                | `system`                            |
| `--format`                                                                               | `scss` or `css`                                                            | The format of the global stylesheet |
| `--path`                                                                                 | The folder to write to                                                     | The folder of the global stylesheet |
| `--name`                                                                                 | The file name, without the underscore or extension                         | `brand-theme`                       |
| `--project`                                                                              | The project whose stylesheet sets the defaults                             | The default project                 |

The engine checks every text and edge pairing and refuses a colour that falls short, naming the
pairing. The file opens with the command that wrote it, so to change the brand, run it again
rather than editing the file.

## Change a token by name

`theme-overrides()` sets system tokens by name in the rule you include it in. Each name is checked,
so a typo fails the build and names the tokens it was likely meant to be, and every token built
from one it changes is declared again, so the elevation shadows follow `shadow-color`. Its rule is
unlayered, so it wins over the theme.

```scss
html {
    @include durusu.theme-overrides((radius-md: 0.25rem, opacity-hover: 0.06));
}
```

A component's own tokens change the same way, with the overrides mixin each component forwards,
such as `button-overrides()`, checked against its [TOKENS.md](../button/TOKENS.md). In
TypeScript, `themeOverrides()` returns the same rule:

```ts
import { themeOverrides } from '@durusu/theming';

style.textContent = themeOverrides({ 'radius-md': '0.25rem' }, { selector: '.square' });
```

### For one component

`theme-overrides()` works in any rule, so it can change a system token for one component and
everything inside it, where the component has no token of its own for that value. Most components
read a system token where their own token is not set, so this reaches every part that reads it:

```scss
// The chart's series and the meter group's parts take the data colours.
.sales durusu-chart {
    @include durusu.theme-overrides((data-1: durusu.token(tertiary), data-2: durusu.token(secondary)));
}

// Every corner on the radius-md stop, in this toolbar only.
.editor-toolbar {
    @include durusu.theme-overrides((radius-md: 0.25rem));
}
```

Two limits apply. A pop-up panel, such as a select's list or a menu, is drawn at the end of the
page, outside the element you scope, so it keeps the page's values: set those on `html`, or with
the [panel](#shared-parts) tokens. And each `duration-*` token is capped under reduced motion, a
cap a plain length in its place loses: change a component's motion with its own `*-duration`
tokens instead.

## Share a look

There are no built-in looks: the engine's own is the one look, and a theme changes it by name. A
look you want to reuse, such as a house style across several apps, is a theme like any other. Keep
it in a partial, and merge what changes over it with `map.deep-merge`, which merges every key name
by name:

```scss
// _house-style.scss
@use '@durusu/theming' as durusu;

$look: (
    font: (family: (Inter, sans-serif)),
    elevation: (1: 2)
);

@mixin overrides {
    @include durusu.theme-overrides((radius-md: 0.25rem));
    @include durusu.card-overrides((padding: 20px, border-radius: durusu.token(radius-lg)));
}
```

```scss
@use 'sass:map';
@use './house-style' as house;

@include durusu.theme(map.deep-merge(house.$look, (color: (primary: durusu.$indigo))));

html {
    @include house.overrides;
}
```

In TypeScript, `defineTheme()` types a theme so your editor completes every key, and an object
spread merges over it:

```ts
import { compileTheme, defineTheme } from '@durusu/theming';

export const houseStyle = defineTheme({ font: { family: ['Inter', 'sans-serif'] } });

compileTheme({ ...houseStyle, color: { primary: 'violet' } });
```

### Corners

Each component picks its own corner from the radius scale, `radius-xs` to `radius-full`, or 0, and
keeps it in one token, such as the button's `border-radius`, shared by all its sizes, or the
card's `border-radius`. Change one component's corner with its overrides mixin, or a stop of the
scale with `theme-overrides()`, which every component on that stop follows:

| Stop   | `xs` | `sm` | `md` | `lg` | `xl` | `2xl` | `3xl` | `4xl` | `full` |
| ------ | ---- | ---- | ---- | ---- | ---- | ----- | ----- | ----- | ------ |
| Length | 2px  | 4px  | 6px  | 8px  | 12px | 16px  | 24px  | 32px  | a pill |

Buttons, toggle buttons, chips, fields and rows are `md`; checkboxes `sm`; alerts `lg`; menus,
panels, popovers, toasts, cards, tables, dialogs and floating drawers `xl`, with a panel's rows
inset 4px at a concentric 8px.

### Shared parts

Three parts look the same in every component that draws them, so each has one set of tokens that
those components fall back to. Set it once with the part's overrides mixin; a component's own token
still wins for that component.

| Part         | Tokens                                                                            | Read by                                                                                                         |
| ------------ | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `panel`      | `border-radius`, `elevation-shadow`, `offset`, `background-color`, `border-color` | Every pop-up panel: select, combobox, autocomplete, treeselect, chips, datepicker, timepicker, menu and popover |
| `focus-ring` | `width`, `offset`, `color`                                                        | Every focus ring drawn outside a part; rings drawn inside one, such as a tab's, keep their own                  |
| `scrollbar`  | `thumb-size`, `inset`, `thumb-color`, `hover-thumb-color`, `active-thumb-color`   | Every styled native scrollbar                                                                                   |

```scss
html {
    @include durusu.panel-overrides((border-radius: durusu.token(radius-2xl)));
    @include durusu.focus-ring-overrides((width: 3px));
    @include durusu.scrollbar-overrides((thumb-color: durusu.token(outline)));
}
```

### Motion

The durations are fixed system tokens, named by their length: `duration-80`, `-150`, `-200`,
`-250`, `-400`, `-500`, `-600`, `-800` and `-1000`. Each is capped under reduced motion, and
each component reads the stop that fits its motion in its own tokens:

| Motion                                                                      | Duration                       |
| --------------------------------------------------------------------------- | ------------------------------ |
| Hover and press                                                             | `duration-150`                 |
| Indicators, thumbs and fills                                                | `duration-250`                 |
| Pop-up panels, menus, tooltips and toasts, in and out                       | `duration-150`, `duration-80`  |
| Accordions, collapsibles, tree branches and the sidebar                     | `duration-250`, `duration-200` |
| Dialogs, in and out; a drawer takes 1.2 times as long in and 1.25 times out | `duration-250`, `duration-200` |

The easing curves are system tokens too, each named for what it is for:

| Token                     | Value                               | For                                            |
| ------------------------- | ----------------------------------- | ---------------------------------------------- |
| `easing-move`             | `cubic-bezier(0.2, 0, 0, 1)`        | Anything that changes place, size or colour    |
| `easing-enter`            | `cubic-bezier(0, 0, 0, 1)`          | Something that comes into view                 |
| `easing-exit`             | `cubic-bezier(0.3, 0, 1, 1)`        | Something that leaves                          |
| `easing-enter-emphasized` | `cubic-bezier(0.05, 0.7, 0.1, 1)`   | A large surface that comes in, such as a sheet |
| `easing-overshoot`        | `cubic-bezier(0.34, 1.56, 0.64, 1)` | A small mark that pops, such as a thumb        |
| `easing-linear`           | `linear`                            | Steady motion, such as a spinner or a shimmer  |

Change one component's motion with its overrides mixin, such as
`dialog-overrides((enter-duration: durusu.token(duration-400), enter-easing: durusu.token(easing-move)))`.
Your own motion follows the same rules when it reads the same tokens:

```scss
@use '@durusu/theming' as durusu;

.panel {
    transition: opacity durusu.token(duration-150) durusu.token(easing-enter);
}
```

### Spacing and edges

There is no spacing system. Each component's padding and gaps are its own tokens,
in pixels, such as the card's `padding` (24px) or the option's `padding-inline` (8px). Every
hairline is 1px, a literal in each component's `border-width`. Change one with the component's
overrides mixin; the focus ring is a [shared part](#shared-parts).

## Dark mode, scopes and switches

Every switch is an attribute on any element, and it applies to everything under it.

| Attribute            | Values                         | Effect                                                                                     |
| -------------------- | ------------------------------ | ------------------------------------------------------------------------------------------ |
| `data-color-scheme`  | `light`, `dark`                | Sets the theme mode. Without it, the page follows the user's setting.                      |
| `data-palette`       | A palette name, such as `blue` | Switches every colour to that palette at runtime, when `css/palettes.css` is loaded        |
| `data-durusu-motion` | `reduced`, `disabled`          | Set on the root by `MotionService`. Without it, reduced motion follows the user's setting. |

To give one part of a page its own brand or look, pass a selector, or include `theme()` inside a
rule:

```scss
@include durusu.theme((color: (primary: durusu.$emerald)), '.campaign');

.sidebar {
    @include durusu.theme((theme-mode: dark));
}

.checkout {
    @include durusu.theme-overrides((primary: durusu.token(tertiary)));
}
```

A theme on `:root` is complete. A scope declares only what its map names, and inherits the rest
from the page: the roles whose colours it gives, with the `secondary`, `tertiary` and neutrals that
`primary` derives and the neutrals that `surface` gives; the type when it names a font;
`color-scheme` when it names a theme mode; and the elevation it sets. So
`(color: (primary: durusu.$emerald))` in a scope changes the brand and keeps the page's status
colours, and `data-palette` switches the same way. It also declares again every token built from
one it changes, such as the elevation shadows, which read `shadow-color`, so they follow.

---

## Use the tokens

In a stylesheet, `token()` reads a system token and fails the build on a name that does not exist,
naming the tokens it was likely meant to be:

```scss
.summary {
    padding: 16px;
    border: 1px solid durusu.token(outline-subtle);
    border-radius: durusu.token(radius-xl);
    background: durusu.token(surface);
    font: durusu.font(body-medium);
    letter-spacing: durusu.token(body-medium-letter-spacing);
}
```

`font()` writes a type style as one CSS `font` value: the weight, the style's size and line
height, and the family, as in `durusu.font(title-medium, semibold)`. A third argument puts another
family in place of the theme's. The `font` shorthand sets no letter spacing, so give that its own
line. It also resets `font-variant-numeric`, so declare `tabular-nums` after it.

Each slot of a component that sets text has one `<slot>-font` token in that form and one
`<slot>-letter-spacing` token beside it, such as the card's `title-font` and
`title-letter-spacing`, so its type changes in one override:

```scss
.reports {
    @include durusu.card-overrides(
        (
            title-font: durusu.font(title-large, semibold),
            title-letter-spacing: durusu.token(title-large-letter-spacing)
        )
    );
}
```

A slot that sets only one property of its type, such as a family or a weight, keeps that one token. So does each property
of a part whose line height lays out other parts: a field's label and value, an alert's text
beside its icon, a timeline's titles beside their markers and a slider's mark labels under the
track, such as `title-font-size` and `title-line-height`.

Each component has its own overrides mixin, checked against its tokens:

```scss
.toolbar {
    @include durusu.button-overrides((filled-background-color: durusu.token(secondary)));
}
```

### Elevation

Something lifted off the page stays on `surface` and takes a shadow, `elevation-1` to
`elevation-5`: a tight contact shadow under the surface and a wide, faint diffuse one. Cards sit
at 1; stuck bars and menus
and select panels sit at 2, popovers and FABs at 3, drawers at 4 and dialogs at 5. A component
names the level it takes in its own `*-elevation-shadow` tokens, such as the card's
`elevation-shadow` or the select's `panel-elevation-shadow`. Overlays, the menus, popovers, toasts,
drawers and dialogs, take `surface-overlay` instead of `surface`, which is `surface` in light mode
and a lighter tint in dark mode, where a shadow barely shows. A raised surface that needs an edge
draws it in `outline-subtle`.

```scss
.floating-note {
    background: durusu.token(surface);
    border: 1px solid durusu.token(outline-subtle);
    box-shadow: durusu.token(elevation-2);
}
```

In TypeScript, the token names are types:

```ts
import { tokenVar } from '@durusu/theming/tokens';

element.style.setProperty('outline-color', tokenVar('primary'));
```

---

## Optional

Everything below is for a need the start above does not cover.

### Without Tailwind: utility classes and type

Apps without Tailwind get the same vocabulary as classes with a `durusu-` prefix: Tailwind's
`bg-primary` is `durusu-bg-primary`. Each class reads a system token, so it follows every theme,
scope and mode. Load them from Sass:

```scss
@use '@durusu/theming' as durusu;

@include durusu.theme((color: (primary: durusu.$violet)));
@include durusu.utility-classes;
@include durusu.type-hierarchy;
```

or as a plain CSS file, after the theme: `@durusu/theming/css/classes.css` (17 KB, 1.7 KB
gzipped).

| Class                                     | Sets                                                                                     |
| ----------------------------------------- | ---------------------------------------------------------------------------------------- |
| `durusu-bg-<colour>`                      | `background-color` to any colour token, such as `durusu-bg-primary-container`            |
| `durusu-text-<colour>`                    | `color`, such as `durusu-text-on-surface-muted`                                          |
| `durusu-border`, `durusu-border-<colour>` | A 1px solid `outline` edge, or only the edge colour                                      |
| `durusu-text-<style>`                     | A type style, such as `durusu-text-title-medium`: family, size, line height and tracking |
| `durusu-font-<weight>`                    | `font-weight`, `light` to `bold`                                                         |
| `durusu-rounded-<stop>`                   | `border-radius`, `xs` to `full`                                                          |
| `durusu-elevation-<level>`                | `box-shadow`, `1` to `5`                                                                 |

```html
<section class="durusu-bg-surface durusu-border durusu-rounded-xl durusu-elevation-1">
    <h2 class="durusu-text-title-medium durusu-font-semibold">Orders</h2>
    <p class="durusu-text-body-medium durusu-text-on-surface-muted">Last 30 days</p>
</section>
```

`type-hierarchy()` styles the native text inside `.durusu-typography`, or inside the selector
you pass, as in `durusu.type-hierarchy('.article')`: the scope is set in body text, `h1` to `h3`
take the headline styles, `h4` to `h6` the title styles, `p` body medium, and `small` and
`figcaption` body small. The headings are `semibold` and the rest `normal`. Display styles are for
marketing, so no element takes them; use `durusu-text-display-large` and its siblings for that.

A type style sets no weight: whatever uses the style picks its weight from the weight scale, as
each component does in its `<part>-font` tokens. So pair `durusu-text-<style>` with a
`durusu-font-<weight>` class, or `durusu.token(font-weight-semibold)` in a stylesheet.

The utility classes sit in their own layer above the components, so a class put on a component
restyles it, and the app's own styles still win. The type hierarchy sits below the components, so
text inside a component keeps the component's own style.

### A brand picked at runtime

A colour that only exists once the app runs, such as a tenant's brand from an API or a colour the
user picks, can't be written at build time. For that, `compileTheme()` is the same engine in
TypeScript, with no Node dependency, so the app can build the theme in the browser and apply it at
once. It adds about 14 KB, gzipped, to the bundle, so use the theme schematic for any colour known
at build time. In a desktop browser, a theme from a new
colour takes about 15 milliseconds to build, the first one 40 to 60 while the engine warms up, and a
colour built before 2 to 4. On a phone, build it when the picker settles rather than on every step
of a drag. It takes the same theme as `theme()`, key for key, and where it goes is an option:
`selector`, as the second argument of `theme()` is in Sass.

```ts
import { compileTheme } from '@durusu/theming';

style.textContent = compileTheme(
    { color: { primary: picked } },
    { selector: '.workspace', layerOrder: false }
);
```

A colour can be any CSS colour string, and a brand that comes as a few swatches can be given as a
palette of tonal steps, such as `{ 500: '#64748b', 700: '#334155' }`, where the step nearest 600
seeds it. `PALETTE_NAMES` lists the palettes, and `DEFAULT_PALETTE` is `cyan`.

### Tailwind 4

```css
/* styles.css */
@import '@durusu/theming/tailwind.css';
@import 'tailwindcss';
@import '@durusu/theming/css/durusu.css';
```

Import the adapter first, so its layer order comes before Tailwind's. Every utility reads a system
token, so it follows every theme, scope and mode:

| Utility                                                            | Reads                                                                           |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| `bg-primary`, `text-on-surface`, `border-outline`, `bg-primary/80` | Every colour token                                                              |
| `rounded-lg`                                                       | The radius scale                                                                |
| `shadow-elevation-1` to `shadow-elevation-5`                       | The elevation shadows, each a key and an ambient shadow                         |
| `font-sans`, `font-semibold`                                       | The font family and the weights                                                 |
| `text-body-medium`, `text-title-large`                             | The type scale, with its line height and tracking; pair it with a `font-*`      |
| `ease-move`, `ease-enter-emphasized`                               | The easing curves                                                               |
| `duration-(--durusu-sys-duration-200)`                             | Any duration, capped under reduced motion                                       |
| `dark:`                                                            | The same switch as the components: `data-color-scheme`, then the user's setting |

To clear Tailwind's own colours, radii, shadows, fonts, type sizes and easings, so that only the
system's remain, also import `@durusu/theming/tailwind-strict.css` after Tailwind.
Tailwind's theme loads with Tailwind, so only a file that comes after it can clear it:

```css
@import '@durusu/theming/tailwind.css';
@import 'tailwindcss';
@import '@durusu/theming/tailwind-strict.css';
@import '@durusu/theming/css/durusu.css';
```

### Write a component

A component's stylesheet uses the component entry point:

```scss
@use '@durusu/theming/component';

/// The height of the panel, which the component owns.
$_height: 2.5rem;

@function all-tokens() {
    @return (
        background-color: component.token(surface),
        border-radius: component.token(radius-lg),
        height: $_height
    );
}

@include component.layer {
    .duc-panel {
        background: component.slot(background-color, all-tokens(), panel);
        min-block-size: component.slot(height, all-tokens(), panel);
    }
}
```

| Member                                                 | What it does                                                                                                                                                                                                          |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `system-tokens()`                                      | Every system token name mapped to its `var()`                                                                                                                                                                         |
| `system-token($system, $name)`                         | One token from a map like that, failing the build on an unknown name. Read colours this way in a function `color-variants()` calls, since it passes a map with `primary` pointed at another role                      |
| `token($name)`                                         | One system token's `var()`, for a value no variant changes                                                                                                                                                            |
| `slot($token, $tokens, $component)`                    | `var(--duc-<component>-<token>, <default>)`, failing the build on a name `$tokens` does not declare, so a typo never compiles to a property without a value. A token declared as `null` has a slot without a fallback |
| `validated-overrides($overrides, $tokens, $component)` | Declares component tokens after checking their names                                                                                                                                                                  |
| `color-variants($component, $color-function)`          | A `.duc-<component>--<role>` modifier for each colour role                                                                                                                                                            |
| `state-layer($ink, $opacity, $fill)`                   | A hover, focus or press layer of the ink over a fill, mixed in OKLab so it shows equally on every hue                                                                                                                 |
| `color-with-opacity($color, $opacity, $over)`          | A colour laid over another with `color-mix()`                                                                                                                                                                         |
| `layer`                                                | States the layer order, then wraps rules in `durusu.components`                                                                                                                                                       |

Each component's `TOKENS.md` is written from its `all-tokens()` by
`node tools/scripts/component-tokens.mjs`, so the reference never drifts from the styles. With
`--check` it fails on a stale reference, or on a token that no stylesheet of the package reads.

---

## How it works

### Three tiers, one way

| Tier             | Where it lives                                                     | Who reads it                              |
| ---------------- | ------------------------------------------------------------------ | ----------------------------------------- |
| Reference values | `src/reference/`: palettes, the role table and the scales          | Only the engine, at build time            |
| System tokens    | `--durusu-sys-*`, emitted by the engine                            | Components, apps and the Tailwind adapter |
| Component tokens | `--duc-<component>-*`, declared by each component's own stylesheet | The component, and apps that restyle it   |

A component reads system and component tokens, never a palette or a raw colour. Its corners,
padding and heights are its own tokens, each defaulting to a stop of a fixed scale or a literal,
and a theme changes them component by component.

### What the browser computes

Each colour is `light-dark(<light>, <dark>)`, resolved against the element's `color-scheme`.
Components lay their state layers with `color-mix()` at the `opacity-*` tokens. Each duration token
is `min(<time>, var(--durusu-sys-duration-cap, <time>))`, registered as a `<time>`, so one property
on the root shortens them all under reduced motion. Nothing themes at runtime in JavaScript.

Colours themselves are resolved ahead of time, because only a build can promise contrast. The
engine makes a tonal palette from each seed, one OKLCH hue and one CAM16 chroma, and reads every slot of every
role from one table, `COLOR_RULES` in `src/reference/roles.ts`: the tone each slot prefers, its
chroma, and the contrast it must keep. Where the preferred tone falls short, the engine moves the
tone just far enough. Every colour lands inside sRGB without turning its hue, and every text and
edge pairing is checked again in both modes against WCAG AA. There is one solver, in TypeScript. The Sass `theme()`
reads the roles it solved for each palette, and the theme schematic writes the same table for any other colour.

### Cascade layers

```css
@layer durusu.tokens, durusu.themes, durusu.base, durusu.components, durusu.utilities;
```

Tokens sit in `durusu.tokens`, scopes and palettes in `durusu.themes`, the structural styles of
`@durusu/base` (overlays, focus, assistive text) in `durusu.base`, and component rules in
`durusu.components`, so a component restyles what the base lays out, and the utility classes in
`durusu.utilities`, so a class put on a component restyles it. The type hierarchy sits in
`durusu.themes`, under the components. App styles are unlayered, so they win without
`!important`. With Tailwind, the adapter places the whole `durusu` layer
between Tailwind's base and its utilities.

### One source, many outputs

The `codegen` target writes every output from the data in `src/`. No output declares a token by hand.

| Output                                                | What it is for                                                                                                         |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `css/durusu.css`                                      | The default theme, complete                                                                                            |
| `css/base.css`                                        | Every token but colour, to pair with one palette file                                                                  |
| `css/palettes/<name>.css`, `css/palettes.css`         | One palette on `:root`, and every palette as a `data-palette` scope                                                    |
| `scss/_palettes.scss`, `scss/_base.scss`              | What the Sass `theme()` reads: every palette's roles, solved by the engine, and the base rules                         |
| `css/classes.css`, `scss/_classes.scss`               | The utility classes and the type hierarchy, as a CSS file and as the `utility-classes()` and `type-hierarchy()` mixins |
| `scss/_registry.scss`                                 | The token names the Sass API checks against                                                                            |
| `scss/_palette-names.scss`                            | A variable for each palette, such as `$orange`, forwarded by `@durusu/theming`                                         |
| `tailwind/`                                           | The Tailwind 4 adapter                                                                                                 |
| `tokens/tokens.ts`                                    | Every token name as a type, at `@durusu/theming/tokens`                                                                |
| `tokens/light.tokens.json`, `tokens/dark.tokens.json` | The default theme as design tokens, for design tools                                                                   |
| `TOKENS.md`                                           | The token reference                                                                                                    |

### Develop the engine

The engine lives in `packages/theming` of the Durusu workspace. It imports nothing from Angular or
rxjs, and a lint rule holds it to that. Its targets run on Node 22.13 or later with no extra tool,
because Node runs the TypeScript sources as they are.

| Command                        | What it does                                                                                       |
| ------------------------------ | -------------------------------------------------------------------------------------------------- |
| `nx codegen @durusu/theming`   | Writes every output in about two seconds                                                           |
| `nx test @durusu/theming`      | Runs the specs in Node: every palette and key in both modes, and Sass `theme()` held to the engine |
| `nx typecheck @durusu/theming` | Checks the engine with `tsconfig.json` (Node-only, `noUncheckedIndexedAccess`)                     |
| `nx lint @durusu/theming`      | Lints the package with the workspace ESLint config                                                 |
| `nx build @durusu/theming`     | Packages the engine into `dist/theming`                                                            |

Test, typecheck and build run `codegen` first. The tools they run (TypeScript, Vitest, ESLint, Sass)
come from the workspace root. Only the Sass entry points need `sass`.
