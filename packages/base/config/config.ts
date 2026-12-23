import { inject, InjectionToken, Injector, isDevMode, Provider } from '@angular/core';
import { devWarning } from '@durusu/base/utils';

/** Possible keys of `T` whose value is a number. */
export type NumericKeys<T> = {
    [K in keyof T]-?: T[K] extends number ? K : never;
}[keyof T];

/** Possible overrides of a config, any of its options, each of which may be `undefined`. */
export type ConfigOverrides<T> = { [K in keyof T]?: T[K] | undefined };

/** Merges partial overrides over a config, one level deep. */
export function mergeConfig<T extends object>(
    defaultConfig: Readonly<T>,
    overrides: ConfigOverrides<T>
): T {
    const result = { ...defaultConfig } as T;
    for (const key of Object.keys(overrides) as (keyof T)[]) {
        // An own `__proto__` key, as `JSON.parse` can give, would set the prototype.
        if (key === '__proto__') continue;
        const value = overrides[key];
        if (value !== undefined) {
            result[key] = value as T[keyof T];
        }
    }
    return result;
}

/** Gets a copy of a config with each numeric option that is not 0 or more back at its default. */
export function resetInvalidNumbers<T extends object>(
    config: T,
    keys: readonly NumericKeys<T>[],
    defaultConfig: Readonly<T>,
    label: string
): T {
    const result = { ...config } as T;

    for (const key of keys) {
        const raw = result[key] as unknown as number;
        if (Number.isFinite(raw) && raw >= 0) continue;

        if (isDevMode()) {
            devWarning(
                `[${label}] Config "${String(key)}" must be a finite number >= 0, got: ${raw}. ` +
                    `Falling back to default (${defaultConfig[key]}).`
            );
        }

        result[key] = defaultConfig[key];
    }

    return result;
}

/** Creates a function that turns partial overrides into a complete, frozen config. */
export function createConfigResolver<T extends object>(
    defaultConfig: Readonly<T>,
    finalize?: (config: T) => T
): (overrides: ConfigOverrides<T> | null | undefined) => Readonly<T> {
    const cache = new WeakMap<ConfigOverrides<T>, Readonly<T>>();

    return overrides => {
        if (!overrides) return defaultConfig;

        const cached = cache.get(overrides);
        if (cached) return cached;

        const merged = mergeConfig(defaultConfig, overrides);
        const finalized = finalize ? finalize(merged) : merged;
        const frozen = Object.freeze(finalized);
        cache.set(overrides, frozen);
        return frozen;
    };
}

/** A configuration that `defineConfig` created, with the functions to provide and read it. */
export interface ConfigDef<T extends object> {
    /** The defaults, frozen. */
    readonly defaults: Readonly<T>;

    /** Creates a provider that overrides options in an injector and the injectors below it. */
    provide(overrides: ConfigOverrides<T>): Provider;

    /** Gets the config in effect in the current injection context. */
    inject(): Readonly<T>;

    /** Gets the config in effect in an injector, outside an injection context. */
    resolve(injector: Injector): Readonly<T>;
}

/** Defines a configuration, with its defaults and the functions to provide and read it. */
export function defineConfig<T extends object>(
    name: string,
    defaults: T,
    finalize?: (config: T) => T
): ConfigDef<T> {
    const frozenDefaults = Object.freeze({ ...defaults }) as Readonly<T>;
    const overridesToken = new InjectionToken<Readonly<ConfigOverrides<T>>>(name + 'Overrides');
    const resolveConfig = createConfigResolver(frozenDefaults, finalize);

    return {
        defaults: frozenDefaults,

        provide: overrides => {
            const localOverrides: Readonly<ConfigOverrides<T>> = Object.freeze({ ...overrides });

            return {
                provide: overridesToken,
                useFactory: (): Readonly<ConfigOverrides<T>> => {
                    // We merge over the overrides of the injector above, so that the options we
                    // leave out keep the values configured there.
                    const parentPartial = inject(overridesToken, {
                        optional: true,
                        skipSelf: true
                    });
                    return parentPartial
                        ? Object.freeze(
                              mergeConfig<ConfigOverrides<T>>(parentPartial, localOverrides)
                          )
                        : localOverrides;
                }
            };
        },

        inject: () => resolveConfig(inject(overridesToken, { optional: true })),

        resolve: (injector: Injector) => resolveConfig(injector.get(overridesToken, null))
    };
}
