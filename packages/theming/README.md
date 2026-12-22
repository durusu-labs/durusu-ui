# @durusu/theming

The Durusu UI theming engine. Design tokens are defined once as data, compiled to CSS custom
properties and resolved by the browser, so a theme changes without rebuilding a component.

The engine is plain TypeScript and Sass. It imports nothing from Angular, so it themes any app that can load a stylesheet.

## Install

```
npm install @durusu/theming
```

`sass` is an optional peer dependency, needed only for the Sass API.

## Develop

| Command                        | What it does                                     |
| ------------------------------ | ------------------------------------------------ |
| `nx build @durusu/theming`     | Writes the publishable package to `dist/theming` |
| `nx test @durusu/theming`      | Runs the specs in Node                           |
| `nx typecheck @durusu/theming` | Checks the engine on its own, Node only          |
| `nx lint @durusu/theming`      | Lints with the workspace ESLint config           |

Theming is the bottom layer of the workspace: it imports only Node built-ins and its own files.

## License

MIT
