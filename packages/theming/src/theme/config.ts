import type { ColorInput } from '../color/format.ts';
import type { PaletteName } from '../reference/palettes.ts';
import type { KeyColorRole } from '../reference/roles.ts';
import type { FontWeightName } from '../reference/typography.ts';
import type { SystemTokenName } from './registry.ts';

/**
 * Possible modes of a theme: light, dark, or system, which follows the page and then the user's setting.
 */
export type ThemeMode = 'light' | 'dark' | 'system';

/** A palette a config writes out, mapping some of the tonal steps from 50 to 950 to colours. */
export type PaletteInput = Partial<
    Record<50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 | 950, ColorInput>
>;

/** A key colour, as a palette name, a palette written out, or a single colour. */
export type KeyColorInput = PaletteName | PaletteInput | ColorInput;

/**
 * The colours of a theme: the key colour of each role, where secondary, tertiary and the surfaces follow primary unless given, and the data colours.
 */
export interface ColorConfig extends Partial<Record<KeyColorRole, KeyColorInput>> {
    /**
     * The key colours of the data colours, from `data-1` on, up to 8. 
     * The ones the list leaves out continue the engine's own order.
     */
    readonly data?: readonly KeyColorInput[];
}

/** The font of a theme: one font stack, which every style is set in, and the weights. */
export interface FontConfig {
    /** The font stack, as one name or a list of names. */
    readonly family?: string | readonly string[];
    /** Numeric weight of each weight name, from 1 to 1000. */
    readonly weight?: Partial<Record<FontWeightName, number>>;
}

/** An elevation, as another elevation level or any CSS box shadow. */
export type ElevationInput = 1 | 2 | 3 | 4 | 5 | (string & {});

/**
 * Object that can be used to configure a theme: the colours, the font and the elevation.
 * Where the theme goes is not in it: pass a `selector` to `compileTheme()` or to the Sass `theme()`.
 */
export interface ThemeConfig {
    /**
     * Mode of the theme. 
     * Defaults to `'system'`, which follows the page's `data-color-scheme` and then the user's setting.
     */
    readonly themeMode?: ThemeMode;
    /**
     * Key colour of each role, where secondary, tertiary and the surfaces follow primary unless given, and the data colours.
     */
    readonly color?: ColorConfig;
    /** The font stack and the weights. */
    readonly font?: FontConfig;
    /** The shadow of each elevation level, from 1 to 5. */
    readonly elevation?: Partial<Record<1 | 2 | 3 | 4 | 5, ElevationInput>>;
}

/**
 * System tokens by their full name, such as `{ 'radius-md': '0.25rem' }`, for `themeOverrides()`.
 */
export type TokenOverrides = Partial<Record<SystemTokenName, string | number>>;

/**
 * Returns a theme as given, typed, so that an editor completes every key and value. 
 * Use it to write a look of your own once, and pass it, or an object spread over it, to `compileTheme()`.
 */
export function defineTheme<const Config extends ThemeConfig>(theme: Config): Config {
    return theme;
}

/**
 * Prints any value in a message, also one that JSON cannot write, such as `NaN`, a symbol or a big integer.
 */
export function describeValue(value: unknown): string {
    if (typeof value === 'number' || typeof value === 'bigint' || typeof value === 'symbol')
        return String(value);
    try {
        return JSON.stringify(value) ?? String(value);
    } catch {
        return Object.prototype.toString.call(value);
    }
}

/** The selectors that mean the root of the page. */
const ROOT_SELECTORS: readonly string[] = [':root', 'html'];

/**
 * Whether a selector is the root of the page rather than a scope, in any letter case, as CSS reads both.
 */
export function isRootSelector(selector: string | undefined): boolean {
    return ROOT_SELECTORS.includes((selector ?? ':root').trim().toLowerCase());
}

/**
 * Returns a selector trimmed, `:root` when none is given, and throws on one that is empty or not text.
 */
export function resolveSelector(selector: unknown): string {
    if (selector === undefined) return ':root';
    if (typeof selector !== 'string' || selector.trim() === '')
        throw new Error(
            '[theme] The selector must be a CSS selector, such as `.brand` or `[data-brand="acme"]`.'
        );
    return selector.trim();
}
