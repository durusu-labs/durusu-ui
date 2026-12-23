import type { Mode } from '../reference/roles.ts';
import {
    resolveSelector,
    isRootSelector,
    type ThemeConfig,
    type TokenOverrides
} from './config.ts';
import { elevationTokens, overrideTokens } from './look.ts';
import { TOKEN_CATALOG, referencedTokens, type TokenGroup } from './registry.ts';
import {
    STATIC_TOKENS,
    buildModeTokens,
    buildTypographyTokens,
    formatTokenValue,
    type BuildOptions,
    type ModeTokens,
    type TokenMap
} from './system.ts';
import { validateThemeConfig } from './validate.ts';

/** Options that say where a theme goes, and how it is built. */
export interface ResolveOptions extends BuildOptions {
    /**
     * Selector the theme is emitted onto. 
     * Defaults to `:root`, and any other selector makes the theme a scope.
     */
    readonly selector?: string;
}

/** A theme resolved to CSS declarations, ready for an emitter. */
export interface ResolvedTheme {
    /** Selector the declarations go on. */
    readonly selector: string;
    /** Whether the theme goes on the root of the page rather than a scope. */
    readonly root: boolean;
    /** Mode the theme was built as. */
    readonly themeMode: 'light' | 'dark' | 'system';
    /** The `color-scheme` the theme sets, or `null` when it inherits the page's. */
    readonly colorScheme: string | null;
    /** Token names and their CSS values, in the order the engine emits them, grouped. */
    readonly tokens: ReadonlyArray<{
        readonly name: string;
        readonly group: TokenGroup;
        readonly value: string;
    }>;
    /** Whether the root switches for colour scheme and motion go with the theme. */
    readonly switches: { readonly colorScheme: boolean; readonly motion: boolean };
}

/** The place of every system token in the order the engine emits them. */
const TOKEN_ORDER = new Map([...TOKEN_CATALOG.keys()].map((name, index) => [name, index]));

/**
 * The default value of every composite token, so a scope can declare one again beside a token it changes.
 */
const COMPOSITE_DEFAULTS: ReadonlyMap<string, string> = (() => {
    const defaults = new Map<string, string>();
    for (const [name, value] of buildTypographyTokens({}, true))
        defaults.set(name, formatTokenValue(value));
    for (const [name, [, value]] of STATIC_TOKENS) defaults.set(name, value);
    return defaults;
})();

/** Composite tokens by each token they read, worked out once from the defaults. */
const COMPOSITES_BY_SOURCE: ReadonlyMap<string, readonly string[]> = (() => {
    const bySource = new Map<string, string[]>();
    for (const [name, value] of COMPOSITE_DEFAULTS) {
        for (const source of new Set(referencedTokens(value)))
            bySource.set(source, [...(bySource.get(source) ?? []), name]);
    }
    return bySource;
})();

/**
 * Returns each composite token that reads one of the given tokens, directly or through another composite.
 */
function dependentComposites(names: Iterable<string>): string[] {
    const queue = [...names];
    const seen = new Set(queue);
    const added: string[] = [];
    for (let index = 0; index < queue.length; index += 1) {
        for (const reader of COMPOSITES_BY_SOURCE.get(queue[index] ?? '') ?? []) {
            if (seen.has(reader)) continue;
            seen.add(reader);
            queue.push(reader);
            added.push(reader);
        }
    }
    return added;
}

/** Composite tokens by each token they read, for the Sass registry. */
export function compositesBySource(): ReadonlyMap<string, readonly string[]> {
    return COMPOSITES_BY_SOURCE;
}

/**
 * Combines a light and a dark token map, giving every colour that differs a `light-dark()` value.
 */
function combineModes(light: TokenMap, dark: TokenMap): Map<string, string> {
    const zipped = new Map<string, string>();
    for (const [name, lightValue] of light) {
        const darkValue = dark.get(name);
        const lightText = formatTokenValue(lightValue);
        const darkText = darkValue === undefined ? lightText : formatTokenValue(darkValue);
        if (lightText === darkText) zipped.set(name, lightText);
        else if (typeof lightValue !== 'string' && typeof darkValue !== 'string')
            zipped.set(name, `light-dark(${lightText}, ${darkText})`);
        else
            throw new Error(
                `[theme] Token "${name}" differs between modes, but only colours can differ in a system theme.`
            );
    }
    return zipped;
}

/** Formats one mode's token map. */
function formatTokens(tokens: TokenMap): Map<string, string> {
    return new Map([...tokens].map(([name, value]) => [name, formatTokenValue(value)]));
}

/**
 * Resolves a theme config into the declarations it emits. A root theme emits every group.
 * A scope emits what its config names and every composite that reads a token it changes.
 */
export function resolveTheme(
    config: ThemeConfig = {},
    options: ResolveOptions = {}
): ResolvedTheme {
    const selector = resolveSelector(options.selector);
    validateThemeConfig(config);
    const root = isRootSelector(selector);
    const mode = config.themeMode ?? 'system';
    const build = (buildMode: Mode): ModeTokens =>
        buildModeTokens(config, buildMode, root, options);

    const light = build(mode === 'dark' ? 'dark' : 'light');
    const values = new Map<string, string>([
        ...(mode === 'system'
            ? combineModes(light.color, build('dark').color)
            : formatTokens(light.color)),
        ...formatTokens(light.typography),
        ...formatTokens(light.static),
        ...elevationTokens(config)
    ]);

    // A scope resolves `var()` where it is declared, 
    // so every composite reading a changed token is declared again.
    const tokens = inEmitOrder(values, !root).map(([name, value]) => ({
        name,
        value,
        group: TOKEN_CATALOG.get(name)?.group ?? 'color'
    }));

    let colorScheme: string | null = null;
    if (mode !== 'system') colorScheme = mode;
    else if (values.has('surface') && root) colorScheme = 'light dark';

    return {
        selector: root ? ':root' : selector,
        root,
        themeMode: mode,
        colorScheme,
        tokens,
        switches: {
            colorScheme: root && values.has('surface') && mode === 'system',
            motion: root
        }
    };
}

/**
 * Resolves system token overrides into the declarations they emit, in the engine's order:
 * each token, checked by name, and every composite that reads one, declared again so it follows.
 */
export function resolveOverrides(overrides: TokenOverrides): Array<readonly [string, string]> {
    return inEmitOrder(overrideTokens(overrides), true);
}

/**
 * Sorts tokens into the engine's order, first adding, when asked, 
 * every composite that reads one of them.
 */
function inEmitOrder(
    values: Map<string, string>,
    withComposites: boolean
): Array<readonly [string, string]> {
    if (withComposites)
        for (const name of dependentComposites(values.keys()))
            values.set(name, COMPOSITE_DEFAULTS.get(name) ?? '');
    return [...values].sort(
        ([first], [second]) => (TOKEN_ORDER.get(first) ?? -1) - (TOKEN_ORDER.get(second) ?? -1)
    );
}
