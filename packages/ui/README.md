# @durusu/ui

The Durusu UI components for Angular: accessible, themeable components built on
`@durusu/base` and styled by `@durusu/theming`.

## Install

```
npm install @durusu/ui @durusu/base @durusu/theming
```

The package needs `@angular/core`, `@angular/common`, `@angular/forms`,
`@angular/platform-browser` and `rxjs`. `sass` is an optional peer dependency, needed only for the Sass API. The three Durusu packages are released together under one version number, so install the same version of each.

## Use

Each component is an entry point of its own, imported by name:

```ts
import { … } from '@durusu/ui/<component>';
```

The scales, styles and tokens that components share are in `@durusu/ui/common`. The primary entry point, `@durusu/ui`, holds no code.

## Develop

| Command                   | What it does                                                  |
| ------------------------- | ------------------------------------------------------------- |
| `nx build @durusu/ui`     | Writes the publishable package to `dist/ui`                   |
| `nx test @durusu/ui`      | Runs the specs in jsdom, then the server render specs in Node |
| `nx typecheck @durusu/ui` | Checks the sources and the specs                              |
| `nx lint @durusu/ui`      | Lints with the workspace ESLint config and the naming rules   |

An entry point is a folder with an `ng-package.json` and an `index.ts`. After adding, moving or removing one, run `pnpm paths`. Components import the base, theming and `common`; `common` imports no component.

## License

MIT
