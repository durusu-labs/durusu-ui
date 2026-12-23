import { emitCss, rule, type CssOptions } from './emit/css.ts';
import { resolveSelector, type ThemeConfig, type TokenOverrides } from './theme/config.ts';
import { systemProperty } from './theme/registry.ts';
import { resolveOverrides, resolveTheme, type ResolveOptions } from './theme/theme.ts';

/** Options that can be used to configure `compileTheme()`. */
export interface CompileOptions
    extends
        Pick<ResolveOptions, 'selector' | 'strictContrast' | 'warn'>,
        Pick<CssOptions, 'layerOrder' | 'banner'> {}

/**
 * Compiles a theme into a stylesheet, on the root of the page or, with a `selector`, as a scope. 
 * It runs in Node and in the browser.
 */
export function compileTheme(theme: ThemeConfig, options: CompileOptions = {}): string {
    return emitCss([resolveTheme(theme, options)], options);
}

/**
 * Compiles system token overrides into an unlayered rule on a selector, `:root` by default.
 * Each name is checked, and every token built from a changed one is declared again.
 */
export function themeOverrides(
    overrides: TokenOverrides,
    options: { readonly selector?: string } = {}
): string {
    const selector = resolveSelector(options.selector);
    const declarations = resolveOverrides(overrides).map(
        ([name, value]) => [systemProperty(name), value] as const
    );
    // Overrides that name no token write no rule, as the Sass mixin writes none.
    return declarations.length === 0 ? '' : `${rule(selector, declarations)}\n`;
}

export {
    defineTheme,
    type TokenOverrides,
    type ThemeConfig,
    type ThemeMode,
    type KeyColorInput,
    type PaletteInput,
    type FontConfig,
    type ElevationInput
} from './theme/config.ts';
export { PALETTE_NAMES, DEFAULT_PALETTE, type PaletteName } from './reference/palettes.ts';
