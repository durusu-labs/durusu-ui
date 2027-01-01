# Durusu UI — Rating

`<durusu-rating>` captures or shows a score out of a small number of stars. Taking input, it is a radio group, one radio a star, so the keyboard and screen readers use it as any radio group. Read-only, it is an image whose text alternative is its value, and it shows a fraction of a star.

```html
<durusu-rating aria-label="Rate this recipe" [(value)]="score" />

<durusu-rating aria-label="Your review" formControlName="review" precision="half" resettable />

<durusu-rating readonly showValue [value]="4.2" />
```

```ts
import { Rating } from '@durusu/ui/rating';
```

Import the standalone `Rating`, or `RatingModule`, which also brings [`RatingStar`](#a-custom-star).

Use five stars unless the domain has another scale. Beside a read-only rating, show the number with `showValue`: the shape and the fill carry the score, the colour does not.

## `<durusu-rating>`

| Input              | Type                     | Default                 | Notes                                                                               |
| ------------------ | ------------------------ | ----------------------- | ----------------------------------------------------------------------------------- |
| `value`            | `number`, two-way        | `0`                     | The score, from 0, none, to `max`. `[(value)]`.                                     |
| `max`              | `number`                 | config → `5`            | How many stars: floored to a whole number of at least 1.                            |
| `precision`        | `RatingPrecision`        | config → `full`         | `full` or `half`: a radio for each star, or each half. See [Precision](#precision). |
| `size`             | `Size`                   | config → `medium`       | `small`, `medium` or `large`: 16, 24 or 32px stars.                                 |
| `readonly`         | `boolean`                | `false`                 | Shows the value: an image, a fraction of a star, no hover, no focus.                |
| `disabled`         | `boolean`                | `false`                 | Also set by a disabled form control; either one disables.                           |
| `resettable`       | `boolean`                | config → `false`        | Choosing the current score again clears it to 0.                                    |
| `showValue`        | `boolean`                | config → `false`        | The value as a number beside the stars, such as "4.2".                              |
| `errorState`       | `boolean`                | the form's              | Forces the invalid look, and `aria-invalid`, on or off.                             |
| `showErrors`       | `ShowErrors`             | forms config            | When an invalid rating shows it: `touched`, `dirty`, `submitted`.                   |
| `aria-label`       | `string`                 | —                       | The rating's name. Read-only, the value is read after it.                           |
| `aria-labelledby`  | `string`                 | —                       | The id of a visible label. Wins over `aria-label`.                                  |
| `aria-describedby` | `string`                 | —                       | A hint or an error message.                                                         |
| `starLabel`        | `(score, max) => string` | config → "3 of 5"       | Names each radio by its score: "3 of 5", "2.5 of 5".                                |
| `valueText`        | `(value, max) => string` | config → "4.2 out of 5" | A read-only rating's value in words.                                                |

| Output          | Payload  | Notes                                                                        |
| --------------- | -------- | ---------------------------------------------------------------------------- |
| `valueChange`   | `number` | From the two-way `value`.                                                    |
| `previewChange` | `number` | The score the pointer previews as it moves over the stars; `0` when it ends. |

| Method            | Notes                                                        |
| ----------------- | ------------------------------------------------------------ |
| `focus(options?)` | Focuses the radio Tab reaches: the chosen one, or the first. |

`errorState` is also readable, as a signal: whether the rating shows as invalid now. `exportAs: 'durusuRating'`.

A value over `max`, written by a form or left by a smaller `max`, is brought down to `max` and reported to the form, so that the form never holds a score the rating cannot show. A value that is not a number reads as 0.

### Anatomy

- **Item**: one star, and in input mode one radio, or one a half of it. Its box is 24px, 16px small and 32px large, 4px from the next.
- **Icon**: the star glyph, outlined when empty and solid when chosen, with round joins.
- **Value**: with `showValue`, the number beside the stars, 8px from them, in `body-small` and `on-surface-muted`.

Every star is drawn in one SVG, each placed from the same origin, so the stars are evenly spaced at every zoom and pixel density, and the focus ring, drawn in the same SVG, is centred on its star. Each star keeps a 1.5rem (24px) hit area, 2.75rem (44px) on a touch screen, centred on the star and widened by half the gap each side, so that the row has no dead space. It overhangs the stars without taking space.

### States

| State          | Stars                                                                                                                                                                                                         |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Empty          | an outline in `outline`                                                                                                                                                                                       |
| Chosen         | solid `primary`, like every other selection                                                                                                                                                                   |
| Partial        | solid `primary` to the fraction, measured across the star's shape, then the empty outline                                                                                                                     |
| Hover          | previews the score to the part under the pointer, the current score too: a `primary` outline round a `primary-container` fill; the rest show empty, and the number beside the stars shows the score previewed |
| Keyboard focus | a 2px `primary` ring, 2px out, round the focused star                                                                                                                                                         |
| Invalid        | every star turns `danger`: solid when chosen, an outline when still to choose, and an outline round a pale `danger` fill when previewed                                                                       |
| Disabled       | every star `on-surface` at `opacity-disabled-content`, solid or outlined, and the value too                                                                                                                   |

A partial star's edge is a hard stop: each pixel is one side or the other, so the edge is a clean line at every pixel density and zoom, and no seam is painted where the two sides meet. Hovering the current score shows it as it is, with no preview.

## Precision

`precision` says how finely a rating takes input. Each part of a star is a radio, and the pointer chooses the part it is over, counted from the star's inline start: with `half`, the first half of the third star chooses 2.5 and the second half 3.

| `precision` | Radios a star | Chooses                                                                             |
| ----------- | ------------- | ----------------------------------------------------------------------------------- |
| `full`      | 1             | 1, 2, 3…                                                                            |
| `half`      | 2             | 0.5, 1, 1.5…                                                                        |
| `exact`     | —             | For a read-only rating; taking input, it takes whole stars and warns in development |

A read-only rating shows any fraction, to a hundredth of a star, whatever its precision: round the value first if it should show halves. A previewed part star is drawn as the hover is: a `primary` stroke round a `primary-container` fill, to the half under the pointer.

## Input and read-only

| Mode      | Role                                                       | Reads as                                                                     |
| --------- | ---------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Input     | `radiogroup`, a `radio` for each star, or each part of one | the rating's name, then each radio as "3 of 5" or "2.5 of 5", checked or not |
| Read-only | `img`                                                      | its name and value, "Product rating: 4.2 out of 5", or the value alone       |

Read-only, the stars are not focusable and take no pointer. With `aria-labelledby`, a read-only rating reads the label, then its value, from a hidden element it renders.

## Pointer and keyboard

A click chooses a star, or with `half` the half of it under the pointer. With `resettable`, a click on the current score clears it. A finger does not preview; a mouse and a pen do. After a click, the score clicked is not previewed again until the pointer moves to another part or leaves, so a cleared score is not repainted at once.

Tab reaches one radio: the chosen one, the part a value between parts is in, or the first.

| Key                      | Effect                                                                                                   |
| ------------------------ | -------------------------------------------------------------------------------------------------------- |
| Arrow Right / Arrow Down | Up a part, a whole star at `full`, focus moving with it (Arrow Left in right to left)                    |
| Arrow Left / Arrow Up    | Down a part, never below the first (Arrow Right in right to left)                                        |
| Page Up / Page Down      | Up or down a whole star                                                                                  |
| Home / End               | The first part / the last                                                                                |
| Space                    | Chooses the focused radio, once however long it is held; clears it when it is the score and `resettable` |
| Backspace / Delete       | Clears the score, when `resettable`                                                                      |

With Control, Alt or Meta held, the keys are the browser's. A key shows the score it chose, even with the pointer resting on another star. When a smaller `max` takes the focused radio away, focus goes to the one Tab reaches.

From a value between parts, the arrows go to the parts either side: at `full`, from 2.6, up to 3 and down to 2. The ring shows for keyboard focus only.

## Forms

A rating is a form control for reactive forms, template-driven forms and `ngModel`. A choice marks the control dirty; focus leaving the stars marks it touched, as a native input's blur does. A disabled control, or the `disabled` input, disables it.

```html
<durusu-rating aria-labelledby="review-label" aria-describedby="review-error" [formControl]="review" />
```

Invalid, by its form and `showErrors`, every star turns `danger` and it sets `aria-invalid`. Put the message under it and point `aria-describedby` at it.

## A custom star

An `<ng-template ratingStar>` draws each star in place of the built-in one. It is given a `RatingStarContext` as `let-star`, and inherits the star's colour as `currentColor`: `primary` when filled, `outline` when empty, the hover colour when previewed, and `danger` when invalid.

```html
<durusu-rating aria-label="How much you love it" [(value)]="love">
    <ng-template ratingStar let-star>
        <svg viewBox="0 0 24 24" aria-hidden="true">
            <path [attr.fill]="star.fill === 100 ? 'currentColor' : 'none'" stroke="currentColor" d="…" />
        </svg>
    </ng-template>
</durusu-rating>
```

| `RatingStarContext` | Type      | Notes                                            |
| ------------------- | --------- | ------------------------------------------------ |
| `$implicit`         | itself    | So that `let-star` reads `star.fill`.            |
| `fill`              | `number`  | How much of the star is filled, from 0 to 100.   |
| `index`             | `number`  | The star's place, from 0.                        |
| `previewed`         | `boolean` | Whether it is in the score the pointer previews. |

A custom star is laid out in its star's box, in HTML, and takes no pointer: the radios over it do. The focus ring is the built-in one, round the star.

## In a field

Put the rating in a [`<durusu-field>`](../field/FIELD.md) to give it a visible label, hints and errors. It connects to the field by itself: it is named by the field's label and described by its hints or errors, and a click on the label focuses it. Its own `aria-labelledby` and `aria-describedby` come first.

```html
<durusu-field>
    <label fieldLabel>Your rating</label>
    <durusu-rating formControlName="stars" />
</durusu-field>
```

## Accessibility

- Name every rating that takes input: `aria-label`, such as "Rate this recipe", or `aria-labelledby`. A rating with neither warns in development.
- Each star, or each part of one, is a radio named by its score, "3 of 5" or "2.5 of 5". Localise it with `starLabel`, or for the whole app with the config.
- A read-only rating is an image named by its value, "4.2 out of 5". Localise it with `valueText`.
- The visible value beside the stars is hidden from assistive technology: the stars, or the rating's name, carry it.
- In forced colours, a chosen star is `Highlight`, an empty one a `CanvasText` outline, the ring `Highlight`, and a disabled rating `GrayText`.

## Configuration

```ts
import { provideRatingConfig } from '@durusu/ui/rating';

providers: [
    provideRatingConfig({
        resettable: true,
        starLabel: (star, max) => `${star} sur ${max}`,
        valueText: (value, max) => `${value} sur ${max}`
    })
];
```

| `RatingConfig` | Default                          |
| -------------- | -------------------------------- |
| `max`          | `5`                              |
| `size`         | `'medium'`                       |
| `precision`    | `'full'`                         |
| `resettable`   | `false`                          |
| `showValue`    | `false`                          |
| `starLabel`    | `(star, max) => "3 of 5"`        |
| `valueText`    | `(value, max) => "4.2 out of 5"` |

Nested providers merge over the ones above them, key by key, and a rating's own inputs win over both.

## Development messages

| Message                                       | When                                                                    |
| --------------------------------------------- | ----------------------------------------------------------------------- |
| `A rating needs a name`                       | A rating that takes input has no `aria-label` or `aria-labelledby`.     |
| `max="…" is not a whole number of stars`      | `max` is a fraction, below 1 or not a number; the stars shown are said. |
| `precision="exact" is for a read-only rating` | A rating that takes input has `exact` precision; it takes whole stars.  |

They are warnings, in development only.

## Theming

```scss
@use '@durusu/ui' as durusu;

.reviews {
    @include durusu.rating-overrides(
        (
            medium-item-size: 1.75rem,
            selected-color: durusu.token(tertiary),
            hover-stroke-color: durusu.token(tertiary),
        )
    );
}
```

The overrides are written on the rule they are in, so they reach every rating under it and a rating the rule itself selects. An unknown token fails the build and lists the valid ones. There are no colour variants: chosen is always `primary` unless a theme says otherwise.

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

`stroke-width` is the star's outline at the medium size, in the star's own units: it scales with the star. Each token is a `--duc-rating-*` property, which you can also set directly. All styles sit in `@layer durusu.components`, so unlayered app CSS wins without `!important`.

## With Tailwind

With `@durusu/ui/tailwind` loaded, utilities resolve to Durusu tokens, so utilities and the
rating follow the same theme and mode.

- **Prefer inputs to classes.** `size="small"` resizes the stars, their spacing and their ring together; `w-*` or `h-*` on the host does not. `disabled` disables; `opacity-*` only looks it.
- **Reach the tokens as arbitrary properties** on the rating or an ancestor: `class="[--duc-rating-selected-color:var(--durusu-sys-warning)]"`.

## Files

| File                  | What it holds                                               |
| --------------------- | ----------------------------------------------------------- |
| `rating.ts`           | `Rating`, `RatingStar`                                      |
| `rating.html`         | The drawing, the radios, a custom star and the value        |
| `rating.scss`         | The styles, in `@layer durusu.components`                   |
| `_rating-tokens.scss` | `all-tokens()`, from the design's spec                      |
| `_rating-theme.scss`  | `overrides()`, forwarded as `rating-overrides()`            |
| `rating-types.ts`     | `RatingPrecision`, `RatingStarContext`, the label functions |
| `rating-config.ts`    | `provideRatingConfig()`                                     |
| `rating-errors.ts`    | Development messages                                        |
| `rating-module.ts`    | `RatingModule`                                              |
