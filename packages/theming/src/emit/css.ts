import { DURATIONS, MOTION_ATTRIBUTE, REDUCED_MOTION_CAP } from '../reference/motion.ts';
import { systemProperty, type TokenGroup } from '../theme/registry.ts';
import { DURATION_CAP_PROPERTY } from '../theme/system.ts';
import type { ResolvedTheme } from '../theme/theme.ts';

/** The cascade layers the engine declares, from weakest to strongest. */
export const LAYERS = {
    tokens: 'durusu.tokens',
    themes: 'durusu.themes',
    base: 'durusu.base',
    components: 'durusu.components',
    utilities: 'durusu.utilities'
} as const;

/**
 * The statement that fixes the order of the engine's layers, so later imports cannot reorder them.
 */
export const LAYER_ORDER = `@layer ${Object.values(LAYERS).join(', ')};`;

/** Options that shape the CSS of a theme. */
export interface CssOptions {
    /** Groups to emit. Defaults to every group the theme resolved. */
    readonly groups?: readonly TokenGroup[];
    /**
     * Layer the theme's rules go in. 
     * Defaults to `durusu.tokens` at the root and `durusu.themes` for a scope.
     */
    readonly layer?: string | false;
    /** Whether the file starts with the layer order statement. Defaults to `true`. */
    readonly layerOrder?: boolean;
    /**
     * Whether a root theme also emits the switches for mode and motion. 
     * Defaults to `true` when no groups are picked.
     */
    readonly switches?: boolean;
    /** Text of the comment the file opens with. */
    readonly banner?: string;
}

/** Indents every line of a block of CSS by two spaces. */
function indent(css: string): string {
    return css
        .split('\n')
        .map(line => (line === '' ? line : `  ${line}`))
        .join('\n');
}

/** Writes a rule from a selector and its declarations. */
export function rule(
    selector: string,
    declarations: ReadonlyArray<readonly [string, string]>
): string {
    return `${selector} {\n${declarations.map(([property, value]) => `  ${property}: ${value};`).join('\n')}\n}`;
}

/** Writes the `@property` registrations that make every capped duration compute to a plain time. */
export function durationProperties(): string {
    return Object.entries(DURATIONS)
        .map(
            ([name, duration]) =>
                `@property ${systemProperty(`duration-${name}`)} {\n  syntax: '<time>';\n  inherits: true;\n  initial-value: ${duration};\n}`
        )
        .join('\n');
}

/**
 * Writes the switches that set the colour scheme from `data-color-scheme`, 
 * which only a theme of the system mode has.
 */
export function colorSchemeSwitches(): string[] {
    return [
        rule("[data-color-scheme='light']", [['color-scheme', 'light']]),
        rule("[data-color-scheme='dark']", [['color-scheme', 'dark']])
    ];
}

/** Writes the switches that set the mode and the motion cap from attributes. */
function rootSwitches(theme: ResolvedTheme): string[] {
    const rules: string[] = [];
    if (theme.switches.colorScheme) rules.push(...colorSchemeSwitches());
    if (theme.switches.motion) {
        rules.push(
            rule(`:root[${MOTION_ATTRIBUTE}='reduced']`, [
                [DURATION_CAP_PROPERTY, REDUCED_MOTION_CAP]
            ]),
            rule(`:root[${MOTION_ATTRIBUTE}='disabled']`, [[DURATION_CAP_PROPERTY, '0ms']]),
            `@media (prefers-reduced-motion: reduce) {\n${indent(rule(`:root:not([${MOTION_ATTRIBUTE}])`, [[DURATION_CAP_PROPERTY, REDUCED_MOTION_CAP]]))}\n}`
        );
    }
    return rules;
}

/** Wraps CSS in a layer, or returns it as it is when no layer is wanted. */
function inLayer(css: string, layer: string | false): string {
    return layer === false ? css : `@layer ${layer} {\n${indent(css)}\n}`;
}

/** Writes one theme's rules, without the layer order statement or the duration registrations. */
function themeRules(theme: ResolvedTheme, options: CssOptions = {}): string {
    const groups = options.groups;
    const declarations: Array<readonly [string, string]> = [];
    if (theme.colorScheme && (!groups || groups.includes('color')))
        declarations.push(['color-scheme', theme.colorScheme]);
    for (const token of theme.tokens) {
        if (groups && !groups.includes(token.group)) continue;
        declarations.push([systemProperty(token.name), token.value]);
    }
    const blocks = [rule(theme.selector, declarations)];
    if (options.switches ?? !groups) blocks.push(...rootSwitches(theme));
    const layer =
        options.layer ??
        (theme.root && !groups?.every(group => group === 'color') ? LAYERS.tokens : LAYERS.themes);
    return inLayer(blocks.join('\n\n'), layer);
}

/**
 * Writes a stylesheet of one or more themes, with the layer order and the duration registrations once.
 */
export function emitCss(themes: readonly ResolvedTheme[], options: CssOptions = {}): string {
    const blocks: string[] = [];
    // A banner cannot end its own comment early.
    if (options.banner) blocks.push(`/* ${options.banner.replace(/\*\//g, '* /')} */`);
    if (options.layerOrder !== false) blocks.push(LAYER_ORDER);
    if (themes.some(theme => theme.switches.motion) && (options.switches ?? !options.groups))
        blocks.push(durationProperties());
    for (const theme of themes) blocks.push(themeRules(theme, options));
    return `${blocks.join('\n\n')}\n`;
}
