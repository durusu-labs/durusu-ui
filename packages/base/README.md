# @durusu/base

The base of Durusu UI for Angular: unstyled, accessible behaviours that components are built from, such as overlays, focus management, keyboard navigation, drag and drop and virtual scrolling. `@durusu/ui` is built on them, and they serve any component library the same way.

## Install

```
npm install @durusu/base @durusu/theming
```

The package needs `@angular/core`, `@angular/common`, `@angular/forms` and `@angular/platform-browser`. `sass` is an optional peer dependency, needed only for the Sass mixins.

## Use

Each behaviour is an entry point of its own, imported by name:

```ts
import { … } from '@durusu/base/<entry>';
```

The primary entry point, `@durusu/base`, holds no code.

| Entry point                | What it holds                                                                     |
| -------------------------- | --------------------------------------------------------------------------------- |
| `@durusu/base/a11y`        | Focus, focus traps, keyboard navigation, announcements, descriptions and IDs.     |
| `@durusu/base/bidi`        | The text direction in effect at an element.                                       |
| `@durusu/base/clipboard`   | Copying text to the clipboard.                                                    |
| `@durusu/base/collections` | Selection models.                                                                 |
| `@durusu/base/config`      | The one way every configurable piece exposes its defaults.                        |
| `@durusu/base/datetime`    | Dates and times without a zone, in the locale's language and calendar.            |
| `@durusu/base/disclosure`  | Content that opens and closes in place.                                           |
| `@durusu/base/drag-drop`   | Dragging with the pointer and the keyboard: lists, trees, grids and resizing.     |
| `@durusu/base/forms`       | A control's form state, for signal forms, reactive forms and `ngModel`.           |
| `@durusu/base/interaction` | The behaviour under anything pressed.                                             |
| `@durusu/base/meter`       | A measured value in a range, judged as the HTML `<meter>` judges it.              |
| `@durusu/base/modal`       | The engine under dialogs, drawers and other modal surfaces.                       |
| `@durusu/base/motion`      | Whether the page animates, and waiting for a transition to end.                   |
| `@durusu/base/observers`   | Watching an element's size and its content.                                       |
| `@durusu/base/overlay`     | Floating panels: placing, stacking, dismissing, and portals.                      |
| `@durusu/base/platform`    | The browser the page runs in, and nodes and events across shadow roots.           |
| `@durusu/base/progress`    | The behaviour under a progress indicator: its value, its mode and its moves.      |
| `@durusu/base/scrolling`   | Virtual scrolling and scrolling containers.                                       |
| `@durusu/base/slider`      | The behaviour under a slider: its range, its form state, its keys and its press.  |
| `@durusu/base/table`       | The engine under a table, and client-side sorting, filtering and paging.          |
| `@durusu/base/testing`     | Events, gestures, mocks and harnesses for specs.                                  |
| `@durusu/base/utils`       | Small helpers: listeners, timers, numbers, input transforms, the styles registry. |

Each entry point has a guide beside its code, named after it, such as `overlay/OVERLAY.md`.

The Sass entry point, `@use '@durusu/base' as base`, forwards the mixins that go with them: `base.a11y-*`, `base.disclosure-*`, `base.motion-*` and `base.overlay-*`.

## Develop

| Command                     | What it does                                                  |
| --------------------------- | ------------------------------------------------------------- |
| `nx build @durusu/base`     | Writes the publishable package to `dist/base`                 |
| `nx test @durusu/base`      | Runs the specs in jsdom, then the server render specs in Node |
| `nx typecheck @durusu/base` | Checks the sources and the specs                              |
| `nx lint @durusu/base`      | Lints with the workspace ESLint config and the naming rules   |

An entry point is a folder with an `ng-package.json` and an `index.ts`. After adding, moving or removing one, run `pnpm paths`. In TypeScript the entry points import only each other: no component and no theming code.

## License

MIT
