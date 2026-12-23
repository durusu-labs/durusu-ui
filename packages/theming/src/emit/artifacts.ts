import { RADIUS } from '../reference/scales.ts';
import { DEFAULT_PALETTE, PALETTES, type PaletteName } from '../reference/palettes.ts';
import {
    COLOR_ROLES,
    DATA_COLORS,
    DATA_PALETTES,
    FEEDBACK_PALETTES,
    TERTIARY_STATUS_CLEARANCE,
    type Mode
} from '../reference/roles.ts';
import {
    neutralTokenNames,
    roleTokenNames,
    systemProperty,
    tokenCatalog,
    TOKEN_GROUPS,
    type TokenEntry
} from '../theme/registry.ts';
import { compositesBySource, resolveTheme } from '../theme/theme.ts';
import {
    buildColorTokens,
    dataPaletteIndex,
    formatTokenValue,
    resolveKeyColor,
    roleFills,
    solveData,
    solveRole,
    tertiaryCandidates
} from '../theme/system.ts';
import type { KeyColorInput, ThemeConfig } from '../theme/config.ts';
import { oklchToOklab, type Oklch } from '../color/space.ts';
import { seedOf, tonalPalette, type TonalPalette } from '../color/tonal.ts';
import { formatColor, formatNumber } from '../color/format.ts';

/** Quotes a string for TypeScript. */
function quote(text: string): string {
    return `'${text.replace(/'/g, "\\'")}'`;
}

/** Writes a union type of token names, one name a line. */
function unionType(name: string, doc: string, names: readonly string[]): string[] {
    return [
        `/** ${doc} */`,
        `export type ${name} =`,
        ...names
            .map(token => `  | ${quote(token)}`)
            .map((line, index, all) => (index === all.length - 1 ? `${line};` : line)),
        ''
    ];
}

/** Writes the TypeScript module of token names, so code can name a token and be checked. */
export function emitTokenTypes(banner?: string): string {
    const entries = tokenCatalog();
    const lines: string[] = [];
    if (banner) lines.push(`/* ${banner} */`, '');
    for (const group of TOKEN_GROUPS) {
        lines.push(
            ...unionType(
                `${group[0]?.toUpperCase()}${group.slice(1)}Token`,
                `Possible names of a ${group} token.`,
                entries.filter(entry => entry.group === group).map(entry => entry.name)
            )
        );
    }
    lines.push(
        '/** Possible names of a system token, without its `--durusu-sys-` prefix. */',
        `export type SystemToken = ${TOKEN_GROUPS.map(group => `${group[0]?.toUpperCase()}${group.slice(1)}Token`).join(' | ')};`,
        '',
        "/** Returns a system token's custom property name, such as `--durusu-sys-primary`. */",
        'export function tokenProperty(name: SystemToken): `--durusu-sys-${SystemToken}` {',
        '  return `--durusu-sys-${name}`;',
        '}',
        '',
        '/** Returns a `var()` reference to a system token, such as `var(--durusu-sys-primary)`. */',
        'export function tokenVar(name: SystemToken): `var(--durusu-sys-${SystemToken})` {',
        '  return `var(--durusu-sys-${name})`;',
        '}',
        ''
    );
    return lines.join('\n');
}

/** A token in the design token interchange format. */
interface DesignToken {
    readonly $type: string;
    readonly $value: string;
    readonly $description: string;
}

/** The design token type of each group. */
const DESIGN_TOKEN_TYPES: Readonly<Record<string, string>> = {
    color: 'color',
    typography: 'typography',
    radius: 'dimension',
    elevation: 'shadow',
    motion: 'duration',
    state: 'number'
};

/** Writes the default theme in one mode as design tokens, grouped, for design tools. */
export function emitDesignTokens(mode: 'light' | 'dark'): string {
    const theme = resolveTheme({ themeMode: mode });
    const values = new Map(theme.tokens.map(token => [token.name, token.value]));
    const tree: Record<string, Record<string, DesignToken>> = {};
    for (const entry of tokenCatalog()) {
        const value = values.get(entry.name);
        if (value === undefined) continue;
        const type = entry.name.startsWith('easing-')
            ? 'cubicBezier'
            : (DESIGN_TOKEN_TYPES[entry.group] ?? 'string');
        tree[entry.group] = {
            ...tree[entry.group],
            [entry.name]: { $type: type, $value: value, $description: entry.description }
        };
    }
    return `${JSON.stringify(tree, null, 2)}\n`;
}

/** Quotes a Sass string. */
function sassString(text: string): string {
    return `'${text.replace(/'/g, "\\'")}'`;
}

/** Writes the Sass registry the component API reads, generated so Sass never builds a theme. */
export function emitSassRegistry(banner?: string): string {
    const entries = tokenCatalog();
    const lines: string[] = [];
    if (banner) lines.push(`// ${banner}`, '');
    lines.push("@use 'sass:string';", '');
    lines.push(
        '/// Every system token name mapped to its `var()` reference.',
        '$token-references: ('
    );
    for (const entry of entries)
        lines.push(`  ${sassString(entry.name)}: var(${systemProperty(entry.name)}),`);
    lines.push(');', '');
    lines.push('/// Every system token name mapped to its group.', '$token-groups: (');
    for (const entry of entries) lines.push(`  ${sassString(entry.name)}: ${entry.group},`);
    lines.push(');', '');
    lines.push(
        '/// Each token mapped to the composite tokens that read it, which a scope must declare again.',
        '$composites-by-source: ('
    );
    for (const [source, readers] of compositesBySource())
        lines.push(`  ${sassString(source)}: (${readers.map(sassString).join(', ')},),`);
    lines.push(');', '');
    const defaults = new Map(resolveTheme({}).tokens.map(token => [token.name, token.value]));
    lines.push('/// The default value of every composite token.', '$composite-defaults: (');
    for (const readers of new Set([...compositesBySource().values()].flat())) {
        lines.push(
            `  ${sassString(readers)}: string.unquote(${sassString(defaults.get(readers) ?? '')}),`
        );
    }
    lines.push(');', '');
    lines.push(
        '/// Colour roles a component can take as a variant.',
        `$color-roles: (${COLOR_ROLES.join(', ')});`,
        '',
        '/// Stops of the radius scale.',
        `$radius-stops: (${Object.keys(RADIUS).map(sassString).join(', ')});`,
        ''
    );
    return lines.join('\n');
}

/** Writes one table row of the token reference. */
function referenceRow(entry: TokenEntry, light: string, dark: string): string {
    const cell = light === dark || dark === '' ? `\`${light}\`` : `\`${light}\` / \`${dark}\``;
    return `| \`${entry.name}\` | ${cell.replace(/\|/g, '\\|')} | ${entry.description} |`;
}

/** Writes the token reference, every system token with its default value in light and dark. */
export function emitTokenReference(banner?: string): string {
    const light = buildColorTokens({}, 'light', 'root');
    const dark = buildColorTokens({}, 'dark', 'root');
    const defaults = new Map(resolveTheme({}).tokens.map(token => [token.name, token.value]));
    const titles: Readonly<Record<string, string>> = {
        color: 'Colour',
        typography: 'Typography',
        radius: 'Radius',
        elevation: 'Elevation',
        motion: 'Motion',
        state: 'State'
    };
    const lines: string[] = [];
    if (banner) lines.push(`<!-- ${banner} -->`, '');
    lines.push(
        '# System tokens',
        '',
        'Every `--durusu-sys-*` token the engine emits, with its value in the default theme. Colours show light and dark.',
        ''
    );
    for (const group of TOKEN_GROUPS) {
        lines.push(`## ${titles[group]}`, '', '| Token | Default | Use |', '| --- | --- | --- |');
        for (const entry of tokenCatalog().filter(candidate => candidate.group === group)) {
            if (group === 'color') {
                const lightValue = light.get(entry.name);
                const darkValue = dark.get(entry.name);
                lines.push(
                    referenceRow(
                        entry,
                        lightValue ? formatTokenValue(lightValue) : '',
                        darkValue ? formatTokenValue(darkValue) : ''
                    )
                );
            } else {
                const value = defaults.get(entry.name) ?? '';
                lines.push(
                    referenceRow(
                        entry,
                        value.length > 90 ? `${value.slice(0, 87)}...` : value,
                        value.length > 90 ? `${value.slice(0, 87)}...` : value
                    )
                );
            }
        }
        lines.push('');
    }
    return lines.join('\n');
}

/** The keys a role's four colours take in the Sass palette table. */
const SLOT_KEYS = ['base', 'on', 'container', 'on-container'];

/**
 * Writes Sass map entries from token names to their values, under other keys where `as` gives them.
 */
function sassEntries(
    values: ReadonlyMap<string, string>,
    names: readonly string[],
    as: readonly string[] = names
): string {
    return names
        .map(
            (name, index) =>
                `${sassString(as[index] ?? name)}: string.unquote(${sassString(values.get(name) ?? '')})`
        )
        .join(', ');
}

/** Returns a theme's token values by name. */
function tokenValues(config: ThemeConfig): Map<string, string> {
    return new Map(resolveTheme(config).tokens.map(token => [token.name, token.value]));
}

/**
 * Writes a Sass variable for each palette, such as `$orange`, which `theme()` takes in place of a bare name.
 */
export function emitSassPaletteNames(banner?: string): string {
    const lines: string[] = [];
    if (banner) lines.push(`// ${banner}`, '');
    lines.push(
        '// Palettes are named by these variables, such as `(primary: durusu.$orange)`, so that an',
        '// editor offers the names and never mistakes them for CSS colours.',
        ''
    );
    for (const [name, steps] of Object.entries(PALETTES)) {
        lines.push(
            `/// The ${name} palette, seeded at ${formatColor(seedOf(steps))}.`,
            `$${name}: ${sassString(name)};`
        );
    }
    return `${lines.join('\n')}\n`;
}

/**
 * Returns one palette's entry in the Sass palette table: 
 * its colours in each mode as each role, every tertiary it may derive, 
 * and its fill as a status colour. `indent` indents the map's keys.
 */
export function emitSassPalette(input: KeyColorInput, indent = '  '): string {
    const lines: string[] = ['('];
    const seed = resolveKeyColor(input, 'primary');
    for (const mode of ['light', 'dark'] as const) {
        const values = tokenValues({ color: { primary: input }, themeMode: mode });
        const feedback = tokenValues({ color: { success: input }, themeMode: mode });
        const given = tokenValues({
            color: { secondary: input, tertiary: input },
            themeMode: mode
        });
        const containers = (['secondary', 'tertiary'] as const)
            .map(
                role =>
                    `'given-${role}-container': string.unquote(${sassString(given.get(`${role}-container`) ?? '')})`
            )
            .join(', ');
        lines.push(`${indent}${sassString(mode)}: (`);
        lines.push(
            `${indent}  'given': (${sassEntries(values, roleTokenNames('primary'), SLOT_KEYS)}, ${containers}),`
        );
        lines.push(
            `${indent}  'feedback': (${sassEntries(feedback, roleTokenNames('success'), SLOT_KEYS)}),`
        );
        lines.push(
            `${indent}  'secondary': (${sassEntries(values, roleTokenNames('secondary'), SLOT_KEYS)}),`
        );
        lines.push(`${indent}  'neutral': (${sassEntries(values, neutralTokenNames())}),`);
        lines.push(
            `${indent}  'data': string.unquote(${sassString(formatTokenValue(solveData(tonalPalette(seed), mode)))}),`
        );
        lines.push(`${indent}),`);
    }
    // A derived tertiary depends on the status colours a theme uses, 
    // so Sass gets every turn it may take and picks one as the engine does.
    const lab = (color: Oklch): string =>
        `(${oklchToOklab(color)
            .map(value => formatNumber(Number(value.toFixed(6))))
            .join(' ')})`;
    const fills = (pair: readonly [Oklch, Oklch]): string => `(${pair.map(lab).join(', ')})`;
    const slots = (option: TonalPalette, mode: Mode): string => {
        const solved = solveRole(option, 'tertiary', mode);
        const values = new Map([...solved].map(([name, value]) => [name, formatTokenValue(value)]));
        return sassEntries(values, roleTokenNames('tertiary'), SLOT_KEYS);
    };
    const options = tertiaryCandidates(seed).map(
        option =>
            `(fills: ${fills(roleFills(option, 'tertiary'))}, 'light': (${slots(option, 'light')}), 'dark': (${slots(option, 'dark')}))`
    );
    lines.push(`${indent}'tertiary-candidates': (${options.join(', ')}),`);
    lines.push(`${indent}'status-fills': ${fills(roleFills(tonalPalette(seed), 'success'))},`);
    lines.push(`${indent}'data-index': ${dataPaletteIndex(seed) + 1},`);
    lines.push(`${indent.slice(2)})`);
    return lines.join('\n');
}

/**
 * Writes the Sass table of every palette's colours, 
 * so `theme()` in Sass gives the same values as the engine without running it.
 */
export function emitSassPalettes(banner?: string): string {
    const lines: string[] = [];
    if (banner) lines.push(`// ${banner}`, '');
    lines.push("@use 'sass:string';", '');
    lines.push(
        '/// Each palette in each mode: as a role it is given to, as a feedback role, as a data colour,',
        '/// with the roles derived from it as primary and every tertiary it may derive.'
    );
    lines.push('$palettes: (');
    for (const palette of Object.keys(PALETTES)) {
        lines.push(`  ${sassString(palette)}: ${emitSassPalette(palette as PaletteName, '    ')},`);
    }
    lines.push(');', '');
    const colorOrder = tokenCatalog()
        .filter(entry => entry.group === 'color')
        .map(entry => sassString(entry.name));
    lines.push(
        '/// Every colour token in the order the engine emits them.',
        `$color-order: (${colorOrder.join(', ')});`,
        ''
    );
    lines.push(
        '/// The palette primary takes when a theme names none.',
        `$default-palette: ${sassString(DEFAULT_PALETTE)};`,
        ''
    );
    lines.push(
        '/// How far in OKLab a derived tertiary keeps from every status colour, where it can.',
        `$tertiary-status-clearance: ${TERTIARY_STATUS_CLEARANCE};`,
        ''
    );
    lines.push(
        '/// The palettes the data colours take, in order, when a theme names none.',
        '/// Primary takes the place of the one nearest its hue, its `data-index`.',
        `$data-palettes: (${DATA_PALETTES.map(sassString).join(', ')});`,
        '',
        '/// How many data colours a theme has.',
        `$data-colors: ${DATA_COLORS};`,
        ''
    );
    lines.push(
        '/// The palette each feedback role takes unless a theme gives another.',
        `$feedback-palettes: (${Object.entries(FEEDBACK_PALETTES)
            .map(([role, palette]) => `${sassString(role)}: ${sassString(palette)}`)
            .join(', ')});`,
        ''
    );
    return lines.join('\n');
}
