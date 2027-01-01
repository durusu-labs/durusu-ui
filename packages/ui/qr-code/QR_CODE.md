# Durusu UI — QR code

A QR code of a link or any other text, for a phone's camera. The library encodes and draws it itself, as one crisp SVG, with no other package.

```html
<durusu-qr-code value="https://durusu-ng.dev" aria-label="QR code of the Durusu site" />
```

```ts
import { QrCode, QrCodeLogo } from '@durusu/ui/qr-code';
```

Or, for an NgModule, `QrCodeModule`: the code and its logo.

## API

`durusu-qr-code` (`exportAs: 'durusuQrCode'`):

| Input             | Type                                        | Default            | Notes                                               |
| ----------------- | ------------------------------------------- | ------------------ | --------------------------------------------------- |
| `value`           | `string`                                    | required           | Text that the code holds, such as a link.           |
| `errorCorrection` | `'low' \| 'medium' \| 'quartile' \| 'high'` | config → `medium`  | How much of the code can be lost and still be read. |
| `aria-label`      | `string`                                    | labels → `QR code` | Accessible name. Say where the code leads.          |
| `aria-labelledby` | `string`                                    | none               | Id of the element that names the code.              |

| Content        | Is                                                |
| -------------- | ------------------------------------------------- |
| `[qrCodeLogo]` | A picture over the centre: an image, SVG or icon. |

| Member     | Is                                                                                 |
| ---------- | ---------------------------------------------------------------------------------- |
| `matrix()` | The code's modules (`size`, `version`, `isDark(row, column)`), or `null` for none. |
| `toSvg()`  | The code as an SVG document, black on white with its quiet zone, to save or print. |

`provideQrCodeConfig({ errorCorrection })` sets the level of every code under it that names none, and `provideQrCodeLabels({ qrCode })` the default name.

`encodeQrCode(text, errorCorrection?)` and `qrCodePath(matrix, offset?)` are exported too, to draw a code somewhere else, such as on a canvas.

## The code

- **Smallest version that fits.** The text is stored as UTF-8 bytes, in the smallest of the 40 versions that holds it at the level asked for. A longer text makes a denser code, so share a short link where you can.
- **Error correction.** `low`, `medium`, `quartile` and `high` let about 7%, 15%, 25% and 30% of the code be damaged or covered. A higher level makes a denser code.
- **Too long.** At most 2,953 bytes fit at `low` and 1,273 at `high`. A longer value draws nothing, and warns in development.
- **No value.** An empty value draws nothing and keeps the code's place.

## Colours

The modules are black and the ground is white in every colour scheme, by fixed tokens and not by the theme's roles: many scanners can't read a light code on a dark ground. The code keeps these colours under forced colours and in print. If you change `module-color` and `background-color`, keep the modules much darker than the ground.

The `padding` round the modules is the code's quiet zone, the light edge that scanners use to find it. Keep some of it when the code sits on a dark or a busy surface.

## A logo

An element with `qrCodeLogo` sits over the centre, on a plate in the ground colour, `logo-size` of the modules' side. It covers modules, so use `errorCorrection="high"` with it and keep it small.

```html
<durusu-qr-code [value]="link" errorCorrection="high" aria-label="QR code of the invite link">
  <img qrCodeLogo src="logo.svg" alt="" />
</durusu-qr-code>
```

## Size

The `size` token is the side of the code with its padding, `8rem` by default. Keep each module at least two pixels wide on a screen: a code of version 5 (37 modules) needs about 5rem.

```scss
@use '@durusu/ui' as durusu;

.ticket {
  @include durusu.qr-code-overrides(
    (
      size: 12rem,
      padding: 12px
    )
  );
}
```

## Saving the code

```html
<durusu-qr-code #code="durusuQrCode" [value]="link" />
<a download="code.svg" [href]="'data:image/svg+xml;charset=utf-8,' + encode(code.toSvg())">Save</a>
```

## Accessibility

- The host is `role="img"`, named "QR code" unless `aria-label` or `aria-labelledby` says more. Name what the code leads to.
- The drawing and the logo are hidden from assistive technology.
- A code helps only people with a camera at hand, so always offer the link itself too, such as in a [share link](../share/SHARE.md).

## Theming

Tokens are in [TOKENS.md](./TOKENS.md). Set them with `qr-code-overrides()`.
