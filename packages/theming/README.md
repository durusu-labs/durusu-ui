# @durusu/theming

The Durusu UI theming engine. A theme is a short description, a palette or your brand colour, a font and a few shadows, and the engine turns it into the `--durusu-sys-*` custom properties that every Durusu component reads. Tokens are defined once as data, compiled to CSS, and resolved by the browser.

```sh
npm install @durusu/theming
```

```scss
@use '@durusu/theming' as durusu;

@include durusu.theme(
    (
        color: (
            primary: durusu.$violet,
        ),
    )
);
```

```ts
import { compileTheme } from '@durusu/theming';

const css = compileTheme({ color: { primary: '#0b5fff' } });
```

| Import                             | What it gives                                                    |
| ---------------------------------- | ---------------------------------------------------------------- |
| `@use '@durusu/theming'`           | The Sass API for apps: `theme()`, `theme-overrides()`, `token()` |
| `@use '@durusu/theming/component'` | The Sass helpers a component's own stylesheet is written with    |
| `@durusu/theming`                  | The TypeScript API: `compileTheme()`, `themeOverrides()`         |
| `@durusu/theming/tokens`           | Every token name as a type                                       |
| `@durusu/theming/css/*`            | Ready-made CSS: the default theme, palettes, utility classes     |
| `@durusu/theming/tailwind.css`     | The Tailwind 4 adapter                                           |
| `@durusu/theming/tokens/*.json`    | The default theme as design tokens, for design tools             |

The Sass API needs `sass`, an optional peer. A Sass theme can only name the palettes the package ships, and a brand colour of your own goes through `compileTheme()` or `ng generate @durusu/ui:theme`.

[THEMING.md](./THEMING.md) is the guide, and [TOKENS.md](./TOKENS.md) lists every token.

## Develop

The engine imports nothing from Angular, so it runs in Node alone. Its outputs are checked in, so the Sass entry points work before any target runs.

| Command                        | What it does                                                        |
| ------------------------------ | ------------------------------------------------------------------- |
| `nx codegen @durusu/theming`   | Writes the CSS, Sass tables, Tailwind adapters, types and TOKENS.md |
| `nx test @durusu/theming`      | Runs the engine specs in Node                                       |
| `nx typecheck @durusu/theming` | Checks the engine with `tsconfig.json`                              |
| `nx lint @durusu/theming`      | Lints with the workspace ESLint config                              |
| `nx build @durusu/theming`     | Packages the engine into `dist/theming`                             |

Run `codegen` after changing `src/`, and commit what it writes.
