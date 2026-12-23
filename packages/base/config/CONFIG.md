# Durusu Base — Config

`@durusu/base/config` is the configuration entry point of the base. Everything in Durusu that
can be configured, in the base and in the components, exposes its defaults through it, and so
all in the same way: an interface, and a pair of functions.

```ts
providers: [provideBadgeConfig({ size: 'small' }), provideCopyToClipboardConfig({ attempts: 3 })];
```

`defineConfig` builds that pair. It is public, so that the base, the components and anything built on them share one helper. Consumers of a component only ever see the functions it produces.

## Making something configurable

Declare the options as an interface with every option required, define the configuration with its defaults, and export its two functions:

```ts
import { defineConfig } from '@durusu/base/config';

/** Object that can be used to configure the defaults of every badge. */
export interface BadgeConfig {
  /** How a badge is drawn. */
  appearance: BadgeAppearance;

  /** Size of a badge. */
  size: Size;
}

/** The configuration of every badge, with its defaults. */
const badgeConfig = defineConfig<BadgeConfig>('BadgeConfig', {
  appearance: 'tonal',
  size: 'medium'
});

/** Configures the defaults of every badge in this injector and below. */
export const provideBadgeConfig = badgeConfig.provide;

/**
 * Gets the defaults of the badge for the current injection context.
 * @docs-private
 */
export const injectBadgeConfig = badgeConfig.inject;
```

The component reads its config where it is created, and uses it as the default of its inputs:

```ts
export class Badge {
  private readonly _config = injectBadgeConfig();
  readonly size = input(this._config.size);
}
```

An input that is bound always takes precedence over the configured default.

The names follow NAMING.md: `<Thing>Config`, `provide<Thing>Config()` and `inject<Thing>Config()`. The injection token behind them is never exported.

## How overrides layer

`provide…Config()` takes any of the options, and works in any provider list: the application's, a route's, a component's `providers` or `viewProviders`.
Each layer is merged over the one above it, one level deep:

```ts
// The application
providers: [provideBadgeConfig({ appearance: 'filled' })];

// A component below it
providers: [provideBadgeConfig({ size: 'small' })];
```

Inside the component, badges are filled and small. Elsewhere, they are filled and medium.

- An option a layer leaves out keeps the value configured above.
- An option given as `undefined` counts as left out, so passing a value that
  may be missing never erases one. `ConfigOverrides<T>` allows `undefined`
  explicitly, so this works with `exactOptionalPropertyTypes`.
- `null` is a real value, and replaces one.
- Within one provider list, the last provider wins.
- Siblings don't see each other's overrides.

The config is copied when provided, so changing the object afterwards has no effect, and the caller's object is never frozen or changed.

## Reading the config

`defineConfig` returns a `ConfigDef<T>`, with `provide` and these:

- **`inject()`**, exported as `inject…Config()`, gives the config in effect in
  the current injection context.
- **`resolve(injector)`** gives it for an injector, outside an injection
  context.
- **`defaults`** is the frozen defaults.

The result is complete and frozen. Each injector computes it once, and every read there gives the same object. With nothing provided, it is `defaults` itself.

## Checking options

Pass a `finalize` function to check or adjust the merged config. It runs once for each injector that has overrides, on the merged result, and never on the defaults. `resetInvalidNumbers` is the common case, for durations and counts:

```ts
const tooltipConfig = defineConfig<TooltipConfig>('TooltipConfig', TOOLTIP_DEFAULTS, config => resetInvalidNumbers(config, ['openDelay', 'closeDelay'], TOOLTIP_DEFAULTS, 'durusu-tooltip'));
```

A value that isn't a finite number of 0 or more is replaced with the default, and in development a warning names the option, prefixed with the label. The keys it takes are typed as `NumericKeys<T>`, so only options that hold a number can be named.

## Lower-level helpers

`mergeConfig` and `createConfigResolver` are the pieces `defineConfig` is built from, for code whose overrides don't come through dependency injection. `mergeConfig` ignores an own `__proto__` key, as `JSON.parse` can produce, so a parsed object can't set the prototype.
