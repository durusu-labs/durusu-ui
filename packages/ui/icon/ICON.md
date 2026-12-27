# Durusu UI — Icon

An icon by name, drawn from the icon registry in the surrounding text's colour. Beside text it is 110% of the text's size; standing alone it takes a size of 16, 24 or 32px. It is decorative unless you name it.

```html
<p><durusu-icon name="map-pin" /> Nairobi, Kenya</p>
<durusu-icon name="warning" color="warning" size="large" aria-label="Warning" />
```

```ts
import { DURUSU_ICONS, IconModule, provideIcons } from '@durusu/ui/icon';

bootstrapApplication(App, { providers: [provideIcons(DURUSU_ICONS)] });
```

Import `Icon` or `IconModule` where you draw icons, and register the icons once, with `provideIcons()` among the app's or a route's providers.

## When to use

| For                                                       | Use                                       |
| --------------------------------------------------------- | ----------------------------------------- |
| A symbol beside a word that says the same                 | a decorative icon                         |
| A symbol that stands for something on its own             | an icon with `aria-label`                 |
| An action shown only as a symbol                          | an icon button, named with `aria-label`   |
| A status                                                  | an icon beside a word, never colour alone |
| Progress you can measure, or a wait of more than a moment | a progress bar or circular progress       |

## Anatomy

1. **The box**: a square of the icon's size, inline, which keeps its place while the icon loads and when it is missing. It carries the icon's name as `data-icon`, for tests and debugging.
2. **The drawing**: the icon's `<svg>`, filling the box, or an icon font's glyph.

Icons are drawn on a 24px grid with a 2px stroke, round caps and round joins, in `currentColor`. That rounded terminal is the system's signature: never mix in square-ended icons.

## API

### `<durusu-icon>`

`Icon`, exported as `durusuIcon`.

| Input             | Type                                          | Default      | Description                                                                                    |
| ----------------- | --------------------------------------------- | ------------ | ---------------------------------------------------------------------------------------------- |
| `name`            | `IconName \| string`                          | `''`         | `search`, or `namespace:name` for an icon of a namespace. Empty draws nothing.                 |
| `size`            | `Size` (`small`, `medium`, `large`)           | the config's | 16, 24 or 32px, when the icon stands alone. Unset, 110% of the surrounding text.               |
| `color`           | `IconColor` (a `Color`, or `muted`)           | unset        | A role's colour, readable as an icon on any surface. Unset, the surrounding text's colour.     |
| `rotate`          | `number`                                      | `0`          | A clockwise turn, in degrees.                                                                  |
| `flip`            | `IconFlip` (`horizontal`, `vertical`, `both`) | unset        | A mirror image.                                                                                |
| `directional`     | `boolean`                                     | `false`      | Whether the icon points along the reading direction, so that it mirrors in right-to-left text. |
| `spin`            | `boolean`                                     | `false`      | Whether the icon turns, as a loading indicator. Still when motion is reduced or off.           |
| `aria-label`      | `string`                                      | unset        | The icon's name, which makes it an image.                                                      |
| `aria-labelledby` | `string`                                      | unset        | The id of what names it, in place of `aria-label`.                                             |

| Property | Type              | Description                                                   |
| -------- | ----------------- | ------------------------------------------------------------- |
| `found`  | `Signal<boolean>` | Whether the icon was found. While it isn't, the box is empty. |

An unknown `size` or `color` is dropped, with a warning while you develop, and the icon falls back as if it were unset.

### `IconRegistry`

The service that holds the icons, provided in root. `provideIcons()`, `provideIconSet()`, `provideIconResolver()` and `provideIconFont()` call it as the app or a route starts; call it yourself to register icons later. An icon drawn before its icon is registered appears when it is, and registering other icons leaves a drawn icon untouched.

| Method                             | Description                                                                                             |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `register(name, svg, options?)`    | Registers one icon's markup, `register('brand:logo', svg)`.                                             |
| `registerMany(icons, options?)`    | Registers `{ name: svg }` in one namespace, prepared with one set of options.                           |
| `registerUrl(name, url, options?)` | Registers an icon loaded from a URL the first time it is drawn.                                         |
| `registerSet(sprite, options?)`    | Registers a sprite's markup: one `<svg>` of many icons, each a `<symbol>`, `<svg>` or `<g>` with an id. |
| `registerSetUrl(url, options?)`    | Registers a sprite loaded from a URL the first time one of its icons is drawn.                          |
| `registerFont(namespace, font)`    | Makes a namespace an icon font.                                                                         |
| `addResolver(resolver)`            | Adds a function that finds a URL for an icon nothing registered has.                                    |
| `get(name)`                        | An `Observable` of the icon's `<svg>`, a fresh copy for each call. It errors for an icon not found.     |
| `names(namespace?)`                | The names registered one by one in a namespace, sorted, for a gallery or a picker.                      |
| `font(namespace)`                  | The icon font a namespace is, or `null`.                                                                |
| `clear()`                          | Forgets every icon, sprite, font and resolver.                                                          |
| `version`                          | A signal that changes whenever icons are registered or cleared.                                         |

Each registering method returns the registry, so calls chain.

### Providers and helpers

| Export                             | Description                                             |
| ---------------------------------- | ------------------------------------------------------- |
| `provideIcons(icons, options?)`    | Registers `{ name: svg }` as the app or a route starts. |
| `provideIconSet(url, options?)`    | Registers a sprite by URL.                              |
| `provideIconResolver(resolver)`    | Adds a resolver.                                        |
| `provideIconFont(namespace, font)` | Makes a namespace an icon font.                         |
| `provideIconConfig(config)`        | Configures the icons in an injector and below it.       |
| `DURUSU_ICONS`                     | Durusu's placeholder icons, `{ name: svg }`.            |

Types: `IconName`, `IconColor`, `IconFlip`, `IconSvg` (a string or `SafeHtml`), `IconOptions`,
`IconNamespaceOptions`, `IconResolver`, `ResolvedIconUrl`, `IconFontSet`, `IconConfig`.

## Sizes

| Where                   | Size                                                                  |
| ----------------------- | --------------------------------------------------------------------- |
| Beside text (no `size`) | 110% of the text (`1.1em`), centred on the capitals, at any text size |
| `small`                 | 16px                                                                  |
| `medium`                | 24px, the icon's own grid                                             |
| `large`                 | 32px                                                                  |
| A component's icon slot | the slot's size, such as a button's icon                              |

The stroke scales with the icon, 2px at 24px and 1.33px at 16px.

The size is set as the icon's font size, and the box is `1em` square of it, so that a slot can size an icon by setting its `font-size` (or its width and height) and an icon font's glyph follows. A size in ems is the surrounding text's.

## Colours

Unset, an icon paints in the surrounding text's colour, which is how it takes the colour of the button, chip or link it sits in. `color` takes a colour role, `primary`, `secondary`, `tertiary`, `success`, `warning`, `danger` or `info`, each readable as text or an icon on any surface, or `muted` for secondary content.

Colour repeats a meaning; it never carries it alone. A status icon goes beside a word.

## In other components

Put an icon in a button, first or last, and the button sizes it: 110% of its label, half the label's size away. An icon-only button, or a FAB, sizes its icon by its own size.

```html
<button durusuButton type="button"><durusu-icon name="plus" />New file</button>
<button durusuIconButton type="button" aria-label="Search"><durusu-icon name="search" /></button>
```

A component that holds icons sizes them on `.duc-icon`, more specifically than the icon's own rules: by `font-size`, or by `inline-size` and `block-size`.

## Turning and mirroring

`rotate` turns the icon clockwise, in degrees, and `flip` mirrors it. A change of either moves in 150ms on `easing-move`, so one chevron can open and close a disclosure:

```html
<durusu-icon name="chevron-down" [rotate]="open ? 180 : 0" />
```

An icon that points along the reading direction, a back arrow, a "next" chevron or a sign-out arrow, is `directional`: it mirrors in right-to-left text. Icons of things, a clock, a search glass, a check mark, stay as they are.

## Loading

`spin` turns the icon, once a second, on `linear`. It stays still when the user prefers reduced motion or motion is off. Say what is loading in words beside it, in a live region if the wait matters; for a wait you can measure, use a progress bar or circular progress.

## Registering icons

**Markup.** `provideIcons({ name: svg })`, in the default namespace or in one of yours:

```ts
provideIcons(DURUSU_ICONS),
provideIcons(BRAND_ICONS, { namespace: 'brand', attributes: { fill: 'currentColor' } })
```

```html
<durusu-icon name="brand:mark" />
```

Options prepare every icon registered with them: `viewBox` for an `<svg>` that has none and no width and height to make it from, and `attributes` set where an icon doesn't set them itself.

**A sprite.** One file of many icons, loaded the first time one of them is drawn. Each icon takes the sprite's drawing attributes (`viewBox`, `fill`, `stroke`, `stroke-width`, caps, joins and rules), then its own. Several sprites in a namespace are searched in order, each loaded only if the ones before lack the icon. A sprite that fails to load is passed over, and its error is reported only for an icon no other sprite has. Gradients, clip paths and other definitions an icon points at must sit inside the icon's own element, not elsewhere in the sprite.

```ts
provideIconSet('/assets/weather.svg', { namespace: 'weather' })
```

**A resolver.** A function that finds a URL for an icon that is neither registered nor in its namespace's sprites. Resolvers are asked in the order added, and each icon once; return `null` to pass it on.

```ts
provideIconResolver((name, namespace) =>
    namespace === 'flags' ? `/assets/flags/${name}.svg` : null
)
```

A URL is loaded once, however many icons ask for it at the same time, and the request is dropped when no icon waits for it any longer. URLs are loaded with `HttpClient`, so interceptors apply, and rendering on a server needs absolute URLs. While an icon loads, its box keeps what it held: the icon before it, or what the server drew.

**An icon font.** A namespace whose icons are glyphs. Load the font's stylesheet yourself.

```ts
provideIconFont('symbols', { className: 'material-symbols-outlined', glyph: 'ligature' }),
provideIconFont('fa', { className: 'fa-solid', glyph: { classPrefix: 'fa-' } })
```

The glyph is drawn in a child that takes the font's classes and the icon's size, whatever size the font's stylesheet sets. It is marked `translate="no"`, so that a page translator leaves a ligature's name, and so its glyph, alone. A name of several classes adds them all, `fa:spinner fa-fw`.

### Durusu's placeholder icons

`DURUSU_ICONS` holds 80 outline icons drawn as the system draws every icon, for the examples and for apps that have no set of their own yet. `IconName` is the union of their names, which `name` suggests in your editor. They are placeholders, not the Durusu icon set.

## Safety

Markup is parsed as XML, where nothing in it runs, then stripped of scripts, `<foreignObject>`, `<iframe>`, `<embed>`, `<object>`, event handler attributes, links to `javascript:`, `vbscript:` and `data:` documents (raster `data:` images stay; a scheme broken up by tabs, line breaks or spaces is read as a browser reads it), and animations that would write a link or a handler. Markup and URLs from a server are safe to draw. Each icon is parsed once and copied for each use.

A `<title>` is removed too: the drawing is hidden from assistive technology, so all it would do is show a tooltip. Name the icon with `aria-label`.

Each copy has ids of its own, and its `url(#id)` and `href="#id"` references follow, so an icon with a gradient, a clip path or a mask paints wherever it is drawn, even when another copy of it is hidden. A `<style>` inside an icon is not scoped: its rules apply to the whole page, so style an icon's shapes with attributes instead.

Markup and URLs marked safe with `DomSanitizer` are taken as they are given.

## Missing icons

An icon nobody registered draws nothing and keeps its box, so the layout doesn't move. `found()` is `false`, the host has the class `duc-icon--missing`, and the icon is warned of once while you develop. Registered later, it appears.

## Configuration

```ts
providers: [provideIconConfig({ size: 'small' })]
```

| Option | Type                | Default | Description                                                               |
| ------ | ------------------- | ------- | ------------------------------------------------------------------------- |
| `size` | `Size \| undefined` | unset   | The size of an icon that names none. Unset, 110% of the surrounding text. |

Nested providers merge over the ones above them, and an icon's own inputs win over both.

## Development warnings

- An icon not found: once per name.
- A decorative icon that is all a button or link holds, which then has no name: give the button an `aria-label`, or the icon one.
- A `size` or `color` the icon doesn't take.

## Theming

```scss
@use '@durusu/ui' as durusu;

.toolbar {
    @include durusu.icon-overrides((stroke-width: 1.5, medium-size: 1.25rem));
}
```

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

`stroke-width` applies to `DURUSU_ICONS` and to any `<svg>` marked `data-durusu-stroke`.

## Accessibility

- An icon beside words that say the same is decorative: `aria-hidden="true"`, and its `<svg>` is hidden too.
- An icon that stands for something alone needs a name. `aria-label` or `aria-labelledby` on the icon makes it `role="img"` with that name; on a button it sits in, the button carries the name.
- Colour never carries a meaning alone.
- In forced colours, icons follow the text colour the system sets.
- `spin` stops under reduced motion; a rotation's change moves without a transition there.
