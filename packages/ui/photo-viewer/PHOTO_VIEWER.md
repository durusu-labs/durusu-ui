# Durusu UI — Photo viewer

Shows photos one at a time on a stage, with a strip of thumbnails to choose from and a caption: a trip, a property listing, a product's angles, a renovation's weeks. People swipe it, drag it with a mouse, press its buttons over the photo's edges, use the arrow keys, or pick a thumbnail. Full screen shows the photos large, on dark, where they can be zoomed and moved about. It can play as a slide show.

```ts
import { PhotoViewerModule } from '@durusu/ui/photo-viewer';
```

```html
<durusu-photo-viewer aria-label="Kenya trip" [photos]="photos" />
```

```ts
readonly photos: Photo[] = [
    { src: '/trip/naivasha.jpg', alt: 'A pink sky over a still lake', title: 'Lake Naivasha' },
    { src: '/trip/gorge.jpg', thumbnail: '/trip/gorge-200.jpg', alt: 'Red cliffs above a dry river' }
];
```

`PhotoViewerModule` brings the viewer and its two template slots. Each is standalone too. `PhotoViewerService` opens photos full screen from anywhere, such as a grid of your own.

## When to use

| For                                           | Use                                 |
| --------------------------------------------- | ----------------------------------- |
| Photos looked at one at a time, large         | a photo viewer                      |
| A grid of photos that open large              | your grid, and `PhotoViewerService` |
| A row of cards, products or quotes            | a carousel                          |
| Many items to browse and compare side by side | a grid list                         |

## Anatomy

1. **Stage**: the carousel's slide, a `radius-2xl` panel in `surface-subtle`, in the viewer's shape (3:2 unless set). The photo sits whole inside it, or fills it cropped.
2. **Previous and next**: the carousel's medium raised icon buttons over the stage's edges, 12px in, disabled at the ends unless it loops.
3. **Full-screen button**: a small raised icon button at the stage's top end corner, 12px in. A press on the photo does the same. **Slide show button**: with `autoplay`, a small raised icon button at the stage's top start corner, 12px in, first in the tab order: stop while it plays, start once stopped.
4. **Caption**: the photo's title in `title-small` and its description under it in `body-small`, `on-surface-muted`, 12px under the stage. Or over the photo's foot, on a band of scrim.
5. **Thumbnail strip**: 56px squares, `radius-md`, 8px apart, the current one ringed in `primary`, 12px from the stage. Under it, over it, or down either side.
6. **Indicators**: optional, the carousel's dots or a "3 / 8" counter under the stage.

The viewer has no size: it is as wide as its place, and the stage's shape sets its height.

## API

### `<durusu-photo-viewer>`

`PhotoViewer`, exported as `durusuPhotoViewer`. A `region`: give it an `aria-label` or `aria-labelledby`; development builds warn when it has neither.

| Input               | Type                               | Default           | Description                                                                                                                                                                      |
| ------------------- | ---------------------------------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `photos`            | `readonly Photo[]`                 | required          | The photos, in order.                                                                                                                                                            |
| `[(index)]`         | `number`                           | `0`               | The photo shown, from 0, clamped.                                                                                                                                                |
| `thumbnails`        | `PhotoViewerThumbnails`            | config, `bottom`  | Where the strip goes: `bottom`, `top`, `start`, `end` or `none`. None for a single photo.                                                                                        |
| `thumbnailsPerView` | `number \| 'auto'`                 | `'auto'`          | `'auto'`: `thumbnail-size` squares, as many as fit, centred while they fit. A number: each a share of the strip, in the stage's shape.                                           |
| `breakpoints`       | `PhotoViewerBreakpoints`           | none              | Settings by the viewer's own width in pixels, each from its width up: `{ 0: { thumbnails: 'bottom' }, 640: { thumbnails: 'end' } }`. Takes `thumbnails` and `thumbnailsPerView`. |
| `captions`          | `PhotoViewerCaptions`              | config, `below`   | `below` the stage, `overlay` on a band of scrim over the photo's foot, or `none`.                                                                                                |
| `indicators`        | `PhotoViewerIndicators`            | config, `none`    | The carousel's `dots`, a `counter`, or `none`.                                                                                                                                   |
| `navigation`        | `'overlay' \| 'outside' \| 'none'` | config, `overlay` | The previous and next buttons: over the stage's edges, beside it, or none.                                                                                                       |
| `loop`              | `boolean`                          | `false`           | Past the last photo the first comes on, and the reverse.                                                                                                                         |
| `autoplay`          | `number \| string \| boolean`      | off               | Plays as a slide show, a photo every this many milliseconds, or `'4s'`. Bare, every 5 seconds.                                                                                   |
| `fit`               | `'contain' \| 'cover'`             | config, `contain` | The photo whole in the stage, or cropped to fill it. Full screen always shows it whole.                                                                                          |
| `aspectRatio`       | `string \| number`                 | config, `'3 / 2'` | The stage's shape, width to height: `'16 / 9'`, `1`.                                                                                                                             |
| `fullscreen`        | `boolean`                          | config, `true`    | Whether it offers full screen: its button, and a press on the photo.                                                                                                             |
| `maxZoom`           | `number`                           | config, `4`       | How far full screen zooms in, as a multiple of the fitted photo. `1` turns zoom off.                                                                                             |

| Output             | Type                | Emits                                                                    |
| ------------------ | ------------------- | ------------------------------------------------------------------------ |
| `photoChange`      | `PhotoViewerChange` | Once it comes to rest on a new photo: `{ index, previousIndex, photo }`. |
| `fullscreenChange` | `boolean`           | `true` as full screen opens, `false` once it has closed.                 |

| Member                                  | Description                                                                                                                                          |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `next()`, `previous()`                  | A photo on or back.                                                                                                                                  |
| `goTo(index)`                           | To a photo, the shorter way round a loop.                                                                                                            |
| `play()`, `pause()`                     | As the slide show's button.                                                                                                                          |
| `openFullscreen()`                      | Shows the photos full screen on the one shown, and returns its `PhotoViewerRef`. Once it closes, the viewer shows the photo full screen last showed. |
| `zoomIn()`, `zoomOut()`, `resetZoom()`  | In full screen: a step in, a step out, fitted again.                                                                                                 |
| `photo()`                               | Signal: the photo shown.                                                                                                                             |
| `zoom()`, `canZoomIn()`, `canZoomOut()` | Signals, in full screen: the zoom, and whether there is room to zoom either way.                                                                     |

### `Photo`

| Property               | Type     | Description                                                                                                            |
| ---------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------- |
| `src`                  | `string` | The photo as the viewer shows it. Required.                                                                            |
| `alt`                  | `string` | What it shows, for people who cannot see it. Required; empty only for a photo that adds nothing.                       |
| `thumbnail`            | `string` | A small version for the strip. Unset, `src`.                                                                           |
| `fullSrc`              | `string` | A large version for full screen and zoom. Unset, `src`.                                                                |
| `srcset`, `sizes`      | `string` | Versions at other widths, as an `<img>` takes them. Full screen uses `fullSrc` in their place, or `srcset` at `100vw`. |
| `width`, `height`      | `number` | The photo's own size, so that its shape is known before it loads.                                                      |
| `title`, `description` | `string` | The caption's two lines.                                                                                               |

### `ng-template[photoViewerCaption]`

`PhotoViewerCaption`. Each photo's caption drawn your way, below the stage or over the photo's foot as `captions` says, and in full screen. Over the photo, a link or a button in it takes its own press, and the rest of the caption lets a press through to the photo. Context: `PhotoViewerCaptionContext`, `$implicit` the photo, `index`, `count`.

```html
<durusu-photo-viewer aria-label="Kenya trip" [photos]="photos">
    <ng-template photoViewerCaption let-photo let-at="index">
        <p><strong>{{ photo.title }}</strong> · Photo: {{ credits[at] }}</p>
    </ng-template>
</durusu-photo-viewer>
```

### `ng-template[photoViewerThumbnail]`

`PhotoViewerThumbnail`. Each thumbnail drawn your way, such as a mark over a video's frame. The viewer keeps the tab around it, its name, its ring and its keys. Context: `PhotoViewerThumbnailContext`, `$implicit` the photo, `index`, `current`.

### `PhotoViewerService`

Opens photos full screen from anywhere: a grid of your own, a link, a button.

```ts
private readonly photoViewer = inject(PhotoViewerService);
private readonly injector = inject(Injector);

open(index: number): void {
    this.photoViewer.open(this.photos, { index, ariaLabel: 'Kitchen renovation', injector: this.injector });
}
```

`open(photos, options?)` returns a `PhotoViewerRef`. Its options, each optional: `index`, `ariaLabel` (unset, the labels' `fullscreen`), `thumbnails`, `thumbnailsPerView`, `breakpoints`, `captions` (`below` or `none`), `indicators`, `loop`, `autoplay`, `maxZoom`, `captionTemplate`, `thumbnailTemplate`, `panelClass`, and `injector`: pass the caller's, so that full screen reaches its providers and takes its direction.

| `PhotoViewerRef` | Description                                             |
| ---------------- | ------------------------------------------------------- |
| `index`          | Signal: the photo shown.                                |
| `state`          | Signal: `opening`, `open`, `closing`, `closed`.         |
| `closed`         | Resolves with the photo last shown, once it has closed. |
| `close()`        | Closes, as its close button and Escape do.              |
| `id`             | The id of the full-screen element.                      |

## Full screen

The whole viewport, in the dark scheme whatever the page's (`fullscreenScheme: 'inherit'` keeps the page's), fading in over 250ms and out over 200ms. A bar along the top says where you are, "3 / 8", and holds zoom out, zoom in and close, medium icon buttons. The viewer fills the rest: the photo whole and as large as it goes, the caption under it, the strip at the viewer's place. Focus goes to the current thumbnail, or to the photos where there is no strip, and back to what opened it on close. It is a modal `dialog` named as the viewer is, and the page under it doesn't scroll. Escape zooms a zoomed photo back out first; a second press closes.

### Zoom

| With                                               | Does                                                                                    |
| -------------------------------------------------- | --------------------------------------------------------------------------------------- |
| The bar's buttons, `+`, `-`                        | A step in or out, half again each, up to `maxZoom`. A step out near fitted lands there. |
| `0`                                                | Fitted again.                                                                           |
| A double click or double tap                       | Twice the size at that point; again, fitted.                                            |
| Two fingers                                        | Pinch to zoom about them; move them to move the photo.                                  |
| A trackpad's pinch, or the wheel with Control or ⌘ | Zoom at the pointer.                                                                    |
| A drag, the wheel, the arrow keys                  | Move a zoomed photo, never past its edges.                                              |

Zoomed, a swipe or a drag moves the photo, not on to the next; the buttons, a thumbnail and the arrow keys in the strip still go on, fitted again. A new photo always shows fitted. One finger on a fitted photo swipes to the next; a second finger turns it into a pinch. A button or a key eases over `zoom-duration`, 200ms; fingers and the wheel follow at once. A live region says "Zoom 150%" as the buttons or keys change it. Only a photo that has loaded zooms: while it loads, or where it failed, the zoom buttons are off. Zooming in stops a slide show.

## Loading

The carousel renders a photo once it comes within one of the view, and keeps it. While a photo loads its frame is `aria-busy` and a skeleton stands in, shown after `300ms` so that a quick load shows nothing; the photo fades in over it. A photo that fails says "This photo could not be loaded" in its place; a thumbnail that fails shows the strip's ground. Thumbnails load lazily. Give `width` and `height` so that nothing shifts as photos arrive.

## Keyboard

| Where          | Key                         | Does                                                               |
| -------------- | --------------------------- | ------------------------------------------------------------------ |
| The photos     | ← →                         | The previous or next photo. Right to left, they swap.              |
| The thumbnails | ← → ↑ ↓                     | Along the tabs, going there; one tab stop for them all. They wrap. |
| The thumbnails | Home, End                   | The first photo, the last.                                         |
| Full screen    | `+` `-` `0`, ← → ↑ ↓ zoomed | Zoom, and move a zoomed photo.                                     |
| Full screen    | Escape                      | Zoomed, back to fitted; fitted, closes.                            |

## Accessibility

- A `region` named by its `aria-label`; in full screen the `dialog` carries the name, and the viewer inside it is no region of its own. The photos' row inside is the carousel, a `group` named "Photos"; each photo a "photo" named "2 / 8", its `<img>` carrying the `alt`.
- The thumbnails are a `tablist`, "Choose photo", each a `tab` with `aria-selected`, controlling its photo, named by its photo's `alt` and where it stands: "Red cliffs, 2 of 8". Their images are decorative.
- A live region says "Photo 3 of 8" once a move settles, quiet while a slide show plays.
- The full-screen button says "View full screen", with `aria-haspopup="dialog"`.
- A slide show follows the WAI-ARIA carousel pattern: its button comes first, a mouse over it or keyboard focus in it holds it, and a choice of your own stops it. It starts stopped under reduced motion. Full screen opens it as the viewer had it, playing or stopped, and the viewer's own waits while full screen is open.
- In forced colours thumbnails keep an edge, the current one ringed in `Highlight`, and an overlaid caption sits on `Canvas`.

## Configuration

```ts
providers: [
    providePhotoViewerConfig({ thumbnails: 'end', captions: 'overlay', maxZoom: 6 }),
    providePhotoViewerLabels({ previous: 'Photo précédente', next: 'Photo suivante' })
];
```

| Config             | Default     |
| ------------------ | ----------- |
| `thumbnails`       | `'bottom'`  |
| `captions`         | `'below'`   |
| `indicators`       | `'none'`    |
| `navigation`       | `'overlay'` |
| `fit`              | `'contain'` |
| `aspectRatio`      | `'3 / 2'`   |
| `fullscreen`       | `true`      |
| `maxZoom`          | `4`         |
| `fullscreenScheme` | `'dark'`    |

| Label                               | Default                                                                                                   |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `photos`, `photo`                   | `'Photos'`, the row's name; `'photo'`, each photo's role description                                      |
| `previous`, `next`                  | `'Previous photo'`, `'Next photo'`                                                                        |
| `stop`, `start`                     | `'Stop slide show'`, `'Start slide show'`                                                                 |
| `thumbnails`, `indicators`          | `'Choose photo'`                                                                                          |
| `thumbnail`                         | `` (position, total, alt) => alt ? `${alt}, ${position} of ${total}` : `Photo ${position} of ${total}` `` |
| `indicator`, `status`               | `` (position, total) => `Photo ${position} of ${total}` ``                                                |
| `openFullscreen`, `closeFullscreen` | `'View full screen'`, `'Close full screen'`                                                               |
| `fullscreen`                        | `'Photos'`: full screen's name when it has none of its own                                                |
| `zoomIn`, `zoomOut`, `zoomLevel`    | `'Zoom in'`, `'Zoom out'`, `` percent => `Zoom ${percent}%` ``                                            |
| `error`, `empty`                    | `'This photo could not be loaded'`, `'No photos'`                                                         |

## Theming

```scss
.listing {
    @include durusu.photo-viewer-overrides((
        stage-border-radius: 0,
        thumbnail-size: 4.5rem,
        current-thumbnail-ring-color: var(--durusu-sys-tertiary)
    ));
}
```

The mixin sets tokens for the viewers inside its selector, full screen included when it opens inside it: put the class on an element around them, or pass it as full screen's `panelClass`.

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

The stage is the carousel's slide and the buttons are Durusu icon buttons: theme the move's timing and the dots with `carousel-overrides()`, the buttons with `button-overrides()`.
