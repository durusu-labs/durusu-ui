# @durusu/base

The base of Durusu UI for Angular: unstyled, accessible behaviours that components are built
from, such as overlays, focus management, keyboard navigation, drag and drop and virtual
scrolling. `@durusu/ui` is built on them, and they serve any component library the same way.

## Install

```
npm install @durusu/base @durusu/theming
```

The package needs `@angular/core`, `@angular/common`, `@angular/forms` and
`@angular/platform-browser`. `sass` is an optional peer dependency, needed only for the Sass mixins.

## Use

Each behaviour is an entry point of its own, imported by name:

```ts
import { … } from '@durusu/base/<entry>';
```

The primary entry point, `@durusu/base`, holds no code.

## Develop

| Command                     | What it does                                                  |
| --------------------------- | ------------------------------------------------------------- |
| `nx build @durusu/base`     | Writes the publishable package to `dist/base`                 |
| `nx test @durusu/base`      | Runs the specs in jsdom, then the server render specs in Node |
| `nx typecheck @durusu/base` | Checks the sources and the specs                              |
| `nx lint @durusu/base`      | Lints with the workspace ESLint config and the naming rules   |

An entry point is a folder with an `ng-package.json` and an `index.ts`. After adding, moving or
removing one, run `pnpm paths`. In TypeScript the entry points import only each other: no component
and no theming code.

## License

MIT
