# Durusu UI — Drawer

A drawer is a panel that slides in from an edge of the viewport, for tasks that keep the page in view: filters, details, settings. A decision is a dialog.

It comes in two presentations:

- **Modal overlay**, the default. It is a dialog: the page behind goes inert and does not scroll, Tab stays inside, Escape and the scrim dismiss it, and focus goes back to where it was.
- **Overlay that is not modal** (`modal: false`). It slides over the page with no scrim, and the page stays in use. It is a labelled complementary region, and traps nothing.

```ts
import {
  Drawer,
  DrawerModule,
  DrawerRef,
  DrawerService,
  DrawerTrigger,
  injectDrawerData,
  provideDrawerConfig
} from '@durusu/ui/drawer';
```

## Opening from code

`DrawerService.open<Result, Data>(content, options?)` takes a component or a `TemplateRef`, and returns a `DrawerRef<Result>`.

```ts
const ref = this.drawers.open<'checkout', Cart>(CartDrawer, { data: this.cart });
if ((await ref.closed) === 'checkout') this.checkout();
```

- A **component** reads the data with `injectDrawerData()` and injects `DrawerRef`.
- A **template** gets the data as `$implicit` and the ref as `drawerRef`: `<ng-template #filters let-current let-ref="drawerRef">`.

```ts
@Component({
  imports: [DrawerModule],
  template: `
    <div drawerHeader>
      <h2 drawerTitle>Your cart</h2>
    </div>
    <div drawerContent>…</div>
    <div drawerActions>
      <button drawerClose>Keep shopping</button>
      <button [drawerClose]="'checkout'">Check out</button>
    </div>
  `
})
export class CartDrawer {
  readonly cart = injectDrawerData<Cart>();
  readonly ref = inject<DrawerRef<'checkout'>>(DrawerRef);
}
```

The drawer and the dialog are two surfaces of the modal engine in `@durusu/base/modal`, and neither imports the other. `DrawerRef` is the engine's `ModalRef`, as `DialogRef` is, and the content parts find the surface they render in, so content written for one opens in the other. Its members are `closed`, `opened`, `state`, `close(result?)`, `dismiss()`, `canDismiss` and `id`.

The content resolves its dependencies from the root injector, unless `options.injector` names another. Pass the caller's `inject(Injector)` to reach its providers, its `provideDrawerConfig()` defaults and its text direction.

`closeAll()` closes every open drawer. `ModalService.closeAll()` from `@durusu/base/modal` closes dialogs as well, as on signing out.

## In the template: `durusu-drawer`

```html
<button [drawerTriggerFor]="order">Order details</button>

<durusu-drawer #order [(open)]="orderOpen" position="bottom" [data]="order" (closed)="done($event)">
  <ng-template let-order let-ref="drawerRef">
    <h2 drawerTitle>{{ order.number }}</h2>
    <div drawerContent>…</div>
  </ng-template>
</durusu-drawer>
```

It shows its template while `open` is true, and emits `opened` once it has entered. Closing it by any means sets `open` back to `false` and emits `closed` with the result, `undefined` for Escape and the scrim. Its inputs are the options below, read as it opens. Its content resolves this element's providers. Destroyed while open, it closes.

`show()`, `close(result?)`, `toggle()` and `ref()`, the open drawer's ref, are available through `exportAs: 'durusuDrawer'`.

## The trigger

```html
<button
  [drawerTriggerFor]="filters"
  [drawerTriggerOptions]="{ position: 'start', data: current }"
  (drawerClosed)="apply($event)"
>
  Filters
</button>
<ng-template #filters let-current let-ref="drawerRef">…</ng-template>
```

`[drawerTriggerFor]` takes a `durusu-drawer`, a component or a template. A click opens the drawer, and the next click closes it. A component or a template opens with the trigger's injector, unless `drawerTriggerOptions` names another. `drawerOpened` emits once it has entered, and `drawerClosed` its result.

The trigger carries `aria-expanded`, `aria-controls` while the drawer shows, and `aria-haspopup="dialog"` when the drawer is modal. Destroying the trigger closes a drawer it opened, since that drawer's content resolves through it.
`open()`, `close()` and `toggle()` are available through `exportAs: 'drawerTrigger'`.

## Options

`open()` options, and the `durusu-drawer` inputs, layer over the `provideDrawerConfig()` defaults. An `undefined` option keeps the default.

| Option                               | Default            | Notes                                                                                                                                                 |
| ------------------------------------ | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `position`                           | `'end'`            | `start`, `end`, `top` or `bottom`. `start` and `end` mirror under RTL.                                                                                |
| `showCloseButton`                    | `true`             | Draws a close button at the top-end corner. It asks `canDismiss`, as Escape does. See [The close button](#the-close-button).                          |
| `closeLabel`                         | labels' `close`    | The close button's accessible name.                                                                                                                   |
| `modal`                              | `true`             | `false` leaves the page in use: no scrim, no scroll lock, no focus trap. Escape closes it only while focus is inside.                                 |
| `floating`                           | `false`            | Holds it off every edge by the `inset` token, rounded on every corner by `border-radius`. Flush, its corners are square.                              |
| `width`                              | token              | A `start` or `end` drawer's width, as a CSS length. Unset, the `width` token. A top or bottom drawer ignores it, with a development warning.          |
| `height`                             | content            | A `top` or `bottom` drawer's height, as a CSS length. Unset, its content's, up to `max-height`. A side drawer ignores it, with a development warning. |
| `enterDuration` / `exitDuration`     | tokens             | How long this drawer and its scrim take to enter and to exit. See [Durations](#durations).                                                            |
| `role`                               | `'dialog'`         | `'alertdialog'` for urgent or destructive confirmations. A drawer that is not modal is `complementary`.                                               |
| `autoFocus`                          | `'first-tabbable'` | The element marked `drawerInitialFocus`, else the first tabbable one. `'dialog'` is the drawer itself; `false` stays put.                             |
| `restoreFocus`                       | `true`             | On close, focus goes back to where it was at open, when it would otherwise be stranded.                                                               |
| `closeOnNavigation`                  | `true`             | Closes as the user goes back or forward, or a router goes to another path. A change of the query or the fragment alone leaves it open.                |
| `panelClass` / `backdropClass`       | —                  | Classes on the overlay pane, as a theming scope, or on the scrim.                                                                                     |
| `data`                               | —                  | `injectDrawerData()` in a component, `$implicit` in a template.                                                                                       |
| `injector`                           | root               | Parent of the content's injector, and where the defaults are read.                                                                                    |
| `canDismiss`                         | `true`             | Asked at each Escape or scrim click. A function may answer later, as a "Discard changes?" confirmation does.                                          |
| `ariaLabel`                          | —                  | Names a drawer that has no visible title. Wins over the title.                                                                                        |
| `ariaLabelledby` / `ariaDescribedby` | title / —          | When something other than the parts names or describes it. An `alertdialog` is described by its content.                                              |

The options down to `backdropClass` can also be set as defaults with `provideDrawerConfig()`, but for the close button's name, which `provideDrawerLabels({ close })` sets, the sizes and the durations. On `durusu-drawer` the ARIA inputs are `aria-label`, `aria-labelledby` and `aria-describedby`.

## Layout of the content

A drawer lays out as a column of three regions: the header, the content and the footer. The footer holds what stays at the foot, such as the signed-in user's card with its actions. A drawer that only needs buttons at its foot can use `drawerActions` alone, in place of a footer.

| Part                 | What it does                                                                                                                                                     |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `drawerHeader`       | A row for the title and the controls beside it, such as a close button. The title takes the room.                                                                |
| `drawerTitle`        | Names the drawer.                                                                                                                                                |
| `drawerContent`      | The body. It grows into the drawer's height, so the footer sits at its foot, and it scrolls. `flush` makes it a column with no padding and no scroll of its own. |
| `drawerFooter`       | A row pinned below the content, above a hairline: a user card, a status line, actions.                                                                           |
| `drawerActions`      | The row of buttons, end-aligned, on its own or inside the footer. `align` is `'start'`, `'center'` or `'end'`.                                                   |
| `drawerClose`        | Closes with the bound value, or `undefined` as a bare attribute. It never submits a form.                                                                        |
| `drawerInitialFocus` | Takes focus at open, in place of the first tabbable element.                                                                                                     |

`@durusu/ui/drawer` exports them as `DrawerHeader`, `DrawerTitle`, `DrawerContent`, `DrawerFooter`, `DrawerActions`, `DrawerClose` and `DrawerInitialFocus`, and `DrawerModule` holds them all. They are the modal engine's parts under the drawer's names, so a content component written with them also opens in a dialog. Put the primary action last in the actions, as in a dialog.

### A flush content

`<div drawerContent flush>` drops the body's padding and its scroll, and lays its children out as a column. One child can then stay put while another scrolls, as a search field above a long menu does. The children pad themselves, and the one that scrolls takes the room left:

```html
<div drawerContent flush>
  <div class="search"><input type="search" aria-label="Search the menu" /></div>
  <nav class="menu" aria-label="Main">…</nav>
</div>
```

```css
.search { padding: 0 24px 12px; }
.menu { flex: 1 1 auto; min-height: 0; overflow: auto; padding-inline: 24px; }
```

Any element that wraps the content, such as a content component's host or a `<form>`, steps out of layout, so the parts stack in the drawer's column. Content with none of the parts, such as a navigation list, is padded and scrolls as a whole.

### Spacing

The title's capitals sit the `padding` from the top, as its text does from the side, and the header's controls sit half of it from the top and the end. The `gap` parts the title from the content.

### Headers and footers of your own

`drawerHeader` and `drawerFooter` are rows, so they take any content and any style. A band of colour reaches the edge with a negative margin of the drawer's `padding`; the drawer's edge is a ring outside its surface, so the band meets it cleanly:

```scss
.banner {
  --duc-drawer-title-text-color: var(--durusu-sys-on-primary);
  --duc-button-text-text-color: var(--durusu-sys-on-primary);
  margin-block: calc(-1 * var(--duc-drawer-padding, 24px)) 0;
  padding-block: 0.75rem;
  background: var(--durusu-sys-primary);
}
```

## The close button

A drawer draws a close button at its top-end corner, so its content needs no close of its own: a medium text button with a close icon, in `close-icon-color`, the same button a dialog draws. It is named by `closeLabel`, and asks `canDismiss` before it closes, as Escape does. It comes last in the tab order, so focus starts in the content; a drawer with nothing else to focus takes focus itself.

- **With a `drawerHeader`**, the button sits at the row's end, and the row keeps clear of it.
- **With a `drawerTitle` and no header**, the title keeps clear of it and lines up with it.
- **With none of the parts**, the content starts below it.

A `drawerClose` inside the `drawerHeader` takes its place, so a header that brings its own close button, or a menu beside it, never shows two. `showCloseButton: false` leaves it out.

## Accessibility

A modal drawer carries its role and `aria-modal="true"`, and is named by its title. The page behind is inert, Tab wraps inside it, and Escape dismisses only the topmost overlay. Focus moves in as the slide starts, without scrolling, so keys typed during it reach the drawer. Menus and dialogs opened from a drawer stack above it.

A drawer that is not modal is a complementary region, named by its title or by `ariaLabel`. Focus moves into it as it opens, and Tab can leave it.

Give a drawer with no visible title an `ariaLabel`, and a header's own icon buttons an `aria-label` each.

## Motion

The surface slides in from its edge over 1.2 times 250ms on `easing-enter`, and out over 1.25 times 200ms on `easing-exit`. The scrim fades with it. The slide is a translation, so the text stays sharp while it moves, and nothing is transformed at rest: fixed-position content inside positions against the viewport. A floating drawer travels its inset further, so it leaves no sliver at the edge. The edge it slides from is a class on the drawer's element from the moment it is created, before anything first styles it, so the surface starts off-screen.

Under reduced motion the slide becomes a fade in place, and the scrim keeps its fade. With motion disabled, drawers appear and leave at once.

A drawer rests on whole device pixels. A length such as `80dvh` or `50%` can leave a bottom or an end drawer on a fraction of one, so the drawer moves towards its edge by that fraction, and nothing shifts once the slide ends.

### Durations

`enterDuration` and `exitDuration` set how long one drawer and its scrim take to enter and to exit, as a CSS time or a number of milliseconds. `0` shows or removes the drawer at once.

```ts
drawers.open(Filters, { enterDuration: '500ms', exitDuration: 150 });
```

```html
<durusu-drawer [(open)]="open" enterDuration="500ms" exitDuration="150ms">…</durusu-drawer>
```

Without them a drawer takes the `enter-duration` and `exit-duration` tokens, which `drawer-overrides()` sets for every drawer, or for the drawers under a `panelClass`. The drawer's phases follow the durations that run: `opened` resolves when the entrance ends and `closed` when the exit ends.

## Structure

```html
<div class="dub-overlay__backdrop dub-overlay__backdrop--dim …"></div>
<div class="dub-overlay__panel …">                        <!-- the pane -->
  <durusu-drawer-container class="duc-drawer duc-drawer--end" role="dialog">
    <div class="duc-drawer__surface">…the content…</div>
  </durusu-drawer-container>
</div>
```

The overlay's backdrop and pane carry only the overlay's classes, and a `backdropClass` or `panelClass` of yours. The drawer's classes start at its own element inside the pane, which carries the edge, `--floating` and the width or height; the pane fits it. The scrim takes the drawer's colour and durations through the pane beside it, from the drawer's stylesheet.

## Theming

The scrim is the system `scrim` colour, with no filter. Set `scrim-filter` to `blur(4px)` to blur the page through it.

Drawers render in a body-level overlay, outside any component's styles. Theme them at the root, or under a `panelClass`, with `drawer-overrides()` from `@durusu/ui`, which fails the build on an unknown token name.

```scss
@use '@durusu/ui' as durusu;

.inspector {
  @include durusu.drawer-overrides((width: 32rem, background-color: var(--durusu-sys-background)));
}
```

```ts
this.drawers.open(InspectorDrawer, { panelClass: 'inspector' });
```

Every token, with its default, is listed in [TOKENS.md](./TOKENS.md).

A frosted scrim, through `backdropClass`:

```css
.scrim-frosted {
  --dub-overlay-backdrop-color: rgb(20 20 30 / 0.12);
  backdrop-filter: blur(6px);
}
```

Blurring the page costs a little on every frame the scrim is up; keep it fordrawers that open now and then.
