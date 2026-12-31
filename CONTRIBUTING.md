# Contributing to Durusu UI

Thanks for helping. This page covers how work flows through the repository. The
[README](README.md) covers the layout and the commands.

## Setup

```
corepack enable
pnpm install
pnpm check
```

Node 22.13 or later, or Node 24, and the pnpm version that `package.json` pins.

`pnpm install` also sets up a pre-commit hook. It formats the staged files, puts their imports in order and moves `@docs-private` to its own line, and leaves unstaged changes alone. It lints nothing else, so a commit is never held up by unfinished work.

## Branches

| Branch            | Builds against            | Takes                                 |
| ----------------- | ------------------------- | ------------------------------------- |
| `main`            | the current Angular major | all new work                          |
| `22.x`, `23.x`, … | that Angular major        | fixes only, cherry-picked from `main` |

A version branch is cut from `main` at a major's first stable release. When `main` moves to the next Angular major, the previous branch keeps receiving fixes. To send a fix to a version branch, merge it to `main` first and add the `backport: 22.x` label. A maintainer cherry-picks it.

Work on a short-lived branch named after the change, such as `fix/select-arrow-keys`, and open a pull request. Nobody pushes to `main` or a version branch directly.

## Pull requests

- **The title is the commit.** Pull requests are squash-merged, and the title becomes the commit message that `nx release` reads to pick the next version and write the changelog.
  A check enforces [Conventional Commits](https://www.conventionalcommits.org):
  - `feat(base/overlay): add arrow offsets` adds a feature (minor)
  - `fix(ui/select): keep the active option in view` fixes a bug (patch)
  - `feat(theming)!: rename the outline roles` breaks the API (major, `!` before the colon)
  - `docs`, `test`, `refactor`, `perf`, `build`, `ci`, `chore` and `revert` cover the rest.
- **Scopes** name what changed: `theming`, `base/<entry>`, `ui/<entry>`,
  `eslint-plugin`, `deps`, `repo`.
- **One change per pull request.** Keep refactors apart from behaviour changes.
- **Checks.** CI lints, typechecks, tests and builds the packages a change affects on Linux, and runs the Angular specs on Windows too. Both must pass.

## What a change needs

- Specs for new behaviour and for every fixed bug.
- The entry point's `.md` doc updated in the same pull request. Docs describe the current API only.
- Screenshots in light and dark for visual changes.
- Names that follow [docs/NAMING.md](docs/NAMING.md). The lint config enforces them, and rejects non-null assertions (`!`).
- `@docs-private` on a line of its own, the last of its doc comment. `eslint --fix` moves it.
- Imports in the order of their layers, with no blank lines between them. `pnpm imports` puts them in order. TypeScript: Angular, other packages, theming, base, ui, `../`, `./`. SCSS: `sass:`, theming, base, `../`, `./`.
- After adding, moving or removing an entry point, `pnpm paths`. After changing a component's tokens, `pnpm tokens`. After changing the `aria-*` attributes a host writes, `pnpm host-aria`.

## Labels

| Label                  | Meaning                                                   |
| ---------------------- | --------------------------------------------------------- |
| `type: *`              | bug, feature, docs, chore, perf                           |
| `pkg: *`               | added automatically from the files a pull request touches |
| `status: needs triage` | new, not yet looked at                                    |
| `status: needs repro`  | waiting for a reproduction from the reporter              |
| `status: blocked`      | waiting on something outside this issue                   |
| `breaking change`      | changes a public API                                      |
| `backport: 22.x`       | merged to `main`, also needed on `22.x`                   |

## Security

Report vulnerabilities privately, as [SECURITY.md](SECURITY.md) describes, never in a public
issue.
