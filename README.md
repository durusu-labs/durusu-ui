# Durusu UI

Durusu UI for Angular: a theming engine, a base of unstyled behaviours and the components built on it. The three are built and released together from this Nx and pnpm workspace.

| Package           | Folder             | What it is                                                                                                          |
| ----------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `@durusu/theming` | `packages/theming` | The theming engine: tokens compiled to CSS custom properties, Sass, Tailwind themes and token files. No Angular.    |
| `@durusu/base`    | `packages/base`    | Unstyled, accessible behaviours: overlays, focus management, keyboard navigation, drag and drop, virtual scrolling. |
| `@durusu/ui`      | `packages/ui`      | The components, built on the base and styled by theming.                                                            |

## Layout

```
packages/
  theming/                @durusu/theming
  base/<entry>/           @durusu/base/<entry>
  ui/common/              @durusu/ui/common: the scales, styles and tokens components share
  ui/<component>/         @durusu/ui/<component>
tools/
  eslint-plugin/          the naming and accessibility lint rules (docs/NAMING.md)
  scripts/                entry-paths, prepare-publish, component-tokens, host-aria, build-schematics, format-staged,
                          organize-imports
  testing/                Vitest setup for the Angular packages
docs/
  NAMING.md               how classes, selectors, injection tokens and files are named
```

## Getting started

Node 22.13 or later, or Node 24, and the pnpm version that `package.json` pins.

```
corepack enable
pnpm install
pnpm check
```

## Commands

| Command                                   | What it does                                                     |
| ----------------------------------------- | ---------------------------------------------------------------- |
| `pnpm check`                              | Lints, typechecks, tests and builds every package                |
| `pnpm affected`                           | The same, for the packages a change touches                      |
| `pnpm lint`, `typecheck`, `test`, `build` | One of those steps for every package                             |
| `pnpm nx <target> @durusu/ui`             | One target of one package, for example `pnpm nx test @durusu/ui` |
| `pnpm format:write`                       | Formats the workspace with Prettier                              |
| `pnpm paths`                              | Rewrites the entry point paths in `tsconfig.base.json`           |
| `pnpm tokens`                             | Rewrites every component's `TOKENS.md` from its token function   |
| `pnpm host-aria`                          | Rewrites the list behind the `no-overwritten-aria-binding` rule  |

`paths`, `tokens` and `host-aria` each take `:check`, which fails when the written file is out of date and writes nothing. `pnpm build` writes each package to `dist/<name>`, ready to publish.

## Rules the configuration enforces

- **Layers.** A package imports only its own layer and the ones below it: theming, then
  base, then ui. The Nx tags in each `package.json` and `@nx/enforce-module-boundaries` in
  the root `eslint.config.mjs` hold the order.
- **Theming is framework-neutral.** It imports nothing from Angular, RxJS or another Durusu
  package.
- **The base knows no component.** In TypeScript its entry points import only each other.
- **Inside `@durusu/ui`, `common` imports no component.**
- **Naming.** Classes, selectors and injection tokens follow [docs/NAMING.md](docs/NAMING.md).
- **No non-null assertions.**
- **`@docs-private` has its own line**, the last of its doc comment.
- **Imports follow the layers.** `pnpm imports` puts them in order.

## Entry points

An entry point is a folder with an `ng-package.json` and an `index.ts`, imported by its path:
`packages/ui/button` is `@durusu/ui/button`. `tsconfig.base.json` maps every entry point to its `index.ts` explicitly, one path each, because editors do not resolve a wildcard to a folder. After adding, moving or removing an entry point, run `pnpm paths`. CI runs `pnpm paths:check`.

The root `tsconfig.json` is for editors only, which read `tsconfig.json` and not
`tsconfig.base.json`.

A package whose root is a Sass module, loaded as `@use '@durusu/ui'`, gets no path for its root, because the Angular builder resolves Sass imports through the same paths and would land on `index.ts`. Where such a root also holds TypeScript, its `package.json` names the source under the `durusu-source` export condition, which `tsconfig.base.json` turns on. The build removes the condition from the published package.

A package build reads the Durusu packages below it as built, from `dist`, so `nx build` builds them first.

## Tests

Vitest runs from the workspace root, with one project per kind of spec in `vitest.config.mts`:

- theming, the schematics and the workspace tools run in plain Node;
- the Angular packages run in jsdom with a zoneless TestBed, against the workspace source;
- files named `*server-render.spec.ts` run a second time in plain Node, with no DOM, as server side rendering runs them.

## Releases

The three packages share one version number and are released together. The number follows the Angular major the packages build against. `main` builds against the current Angular major; at a major's first stable release a version branch such as `22.x` is cut, and it takes fixes only.

Versions and the changelog come from the commit history, which follows
[Conventional Commits](https://www.conventionalcommits.org):

```
pnpm nx release version      # picks the next version and writes it to each package.json
pnpm build                   # writes dist/<name> with that version and real dependency ranges
pnpm nx release changelog    # writes CHANGELOG.md, tags the commit and drafts the GitHub release
pnpm nx release publish      # publishes dist/theming, dist/base and dist/ui
```

Add `--dry-run` to any `nx release` step to see what it would do. Before the first tag exists,
`nx release version` starts from the version in the package manifests.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Report vulnerabilities as [SECURITY.md](SECURITY.md)
describes.

## License

[MIT](LICENSE)
