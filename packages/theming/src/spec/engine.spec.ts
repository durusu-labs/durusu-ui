import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as sass from 'sass';
import { describe, expect, it } from 'vitest';
import { WHITE, BLACK, isInSrgb, toSrgbGamut, type Oklch } from '../color/space.ts';
import {
    compileTheme,
    PALETTE_NAMES,
    themeOverrides,
    type CompileOptions,
    type ThemeConfig
} from '../index.ts';
import { cam16HueAndChroma, contrastRatio, toneOf } from '../color/tone.ts';
import { hueAt, seedOf, tonalPalette } from '../color/tonal.ts';
import { formatColor, roundInsideSrgb } from '../color/format.ts';
import { emitSassPalette } from '../emit/artifacts.ts';
import { emitTailwindCss, tailwindMappings } from '../emit/tailwind.ts';
import { PALETTES } from '../reference/palettes.ts';
import { buildColorTokens, buildStaticTokens } from '../theme/system.ts';
import { roleTokenNames, TOKEN_CATALOG } from '../theme/registry.ts';
import {
    COLOR_ROLES,
    COLOR_RULES,
    CONTAINER_CHROMA,
    FEEDBACK_PALETTES,
    STATUS_ROLES
} from '../reference/roles.ts';
import { resolveTheme } from '../theme/theme.ts';

/** The package root, where the Sass entry points live. */
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** Returns a theme's tokens by name, with quotes made single so they compare with the fixture. */
function tokenMap(config: Parameters<typeof resolveTheme>[0]): Map<string, string> {
    return new Map(
        resolveTheme(config).tokens.map(token => [token.name, token.value.replace(/"/g, "'")])
    );
}

/**
 * Returns every system token a stylesheet declares, the last declaration of each winning, with the
 * colour scheme it sets.
 */
function declared(css: string): Record<string, string> {
    const tokens: Record<string, string> = {};
    const body = css.replace(/@property[^}]*\}/g, '');
    for (const match of body.matchAll(/(--durusu-sys-[\w-]+|color-scheme):\s*([^;]+);/g)) {
        const [, name = '', value = ''] = match;
        tokens[name] = value.trim().replace(/"/g, "'");
    }
    return tokens;
}

/** Compiles Sass against the package's entry points. */
function compileSass(source: string): string {
    const packageImporter: sass.FileImporter<'sync'> = {
        // `@durusu/theming` is the package root, as the package exports map it.
        findFileUrl: url =>
            url === '@durusu/theming' || url.startsWith('@durusu/theming/')
                ? new URL(`${pathToFileURL(root).href}${url.slice('@durusu/theming'.length)}`)
                : null
    };
    return sass.compileString(source, { importers: [packageImporter] }).css;
}

describe('theme builder', () => {
    it('keeps the brand colour exactly as primary wherever its contrast holds, and the nearest tone that holds elsewhere', () => {
        for (const name of PALETTE_NAMES) {
            const seed = seedOf(PALETTES[name]);
            const tokens = buildColorTokens({ primary: name }, 'light', 'root');
            const primary = tokens.get('primary');
            const surface = tokens.get('surface');
            if (!primary || typeof primary === 'string' || !surface || typeof surface === 'string')
                throw new Error(`${name} has no primary.`);
            // A seed outside sRGB has no exact colour to keep, so it is held to the tone and hue
            // alone.
            const held = contrastRatio(WHITE, seed) >= 4.52 && contrastRatio(seed, surface) >= 3.02;
            if (held && isInSrgb(seed)) {
                expect(formatColor(primary), name).toBe(formatColor(roundInsideSrgb(seed)));
            } else if (held) {
                expect(Math.abs(toneOf(primary) - toneOf(toSrgbGamut(seed))), name).toBeLessThan(
                    0.1
                );
                expect(Math.abs(primary.h - seed.h), name).toBeLessThan(0.5);
            } else {
                // Moved just far enough: white on it is within a hair of 4.5:1.
                expect(contrastRatio(WHITE, primary), name).toBeGreaterThanOrEqual(4.5);
                expect(contrastRatio(WHITE, primary), name).toBeLessThan(4.6);
                expect(toneOf(primary), name).toBeLessThan(toneOf(seed));
            }
        }
    });

    it("takes each slot's hue from the palette's own steps at its tone, or at the tone its rule names, and one hue from a single colour", () => {
        for (const name of PALETTE_NAMES) {
            const palette = tonalPalette(PALETTES[name]);
            for (const mode of ['light', 'dark'] as const) {
                const tokens = buildColorTokens({ primary: name }, mode, 'root');
                for (const token of roleTokenNames('primary')) {
                    const color = tokens.get(token);
                    // A slot with almost no colour has no hue worth holding.
                    if (!color || typeof color === 'string' || cam16HueAndChroma(color).chroma < 8)
                        continue;
                    const hueTone =
                        token === 'primary-container'
                            ? COLOR_RULES[mode].container.hueTone
                            : undefined;
                    const turn = Math.abs(
                        ((color.h - hueAt(palette, hueTone ?? toneOf(color)) + 540) % 360) - 180
                    );
                    expect(turn, `${name} ${token} ${mode}`).toBeLessThan(1);
                }
            }
        }
        const hues = (['light', 'dark'] as const).flatMap(mode => {
            const tokens = buildColorTokens({ primary: '#7c3aed' }, mode, 'root');
            return roleTokenNames('primary')
                .map(token => tokens.get(token))
                .filter(
                    (color): color is Oklch =>
                        typeof color === 'object' && cam16HueAndChroma(color).chroma >= 8
                );
        });
        for (const color of hues)
            expect(Math.abs(((color.h - (hues[0]?.h ?? 0) + 540) % 360) - 180)).toBeLessThan(1);
    });

    it('solves every role from the table in both modes, whatever colour a theme gives', () => {
        for (const color of [
            '#ffd400',
            '#00ff00',
            '#0000ff',
            '#111111',
            '#fafafa',
            '#ff00ff',
            '#7c3aed'
        ]) {
            expect(
                () =>
                    resolveTheme(
                        { color: { primary: color, success: color } },
                        { strictContrast: true }
                    ),
                color
            ).not.toThrow();
        }
    });

    it('gives each container one tint in both modes: the same hue, and the same CAM16 chroma as far as the gamut allows', () => {
        for (const name of PALETTE_NAMES) {
            const modes = (['light', 'dark'] as const).map(mode =>
                buildColorTokens({ primary: name }, mode, 'root')
            );
            for (const role of COLOR_ROLES) {
                const [lightColor, darkColor] = modes.map(tokens => {
                    const color = tokens.get(`${role}-container`);
                    if (!color || typeof color === 'string')
                        throw new Error(`${name} has no ${role} container.`);
                    return color;
                });
                if (!lightColor || !darkColor) throw new Error(`${name} has no ${role} container.`);
                const [light, dark] = [
                    cam16HueAndChroma(lightColor).chroma,
                    cam16HueAndChroma(darkColor).chroma
                ];
                if (light >= 8 && dark >= 8)
                    expect(
                        Math.abs(((lightColor.h - darkColor.h + 540) % 360) - 180),
                        `${name} ${role} hue`
                    ).toBeLessThan(1.5);
                const budget = CONTAINER_CHROMA[role];
                // Neither mode goes over the budget, and sRGB may hold less at a light tone, so
                // only the ceiling is shared.
                expect(dark, `${name} ${role} dark`).toBeLessThanOrEqual(budget + 1);
                expect(light, `${name} ${role} light`).toBeLessThanOrEqual(budget + 1);
                expect(light, `${name} ${role}`).toBeGreaterThan(0);
            }
        }
        // A grey key keeps grey containers.
        for (const mode of ['light', 'dark'] as const) {
            expect(
                buildColorTokens({ primary: '#808080' }, mode, 'root').get('primary-container')
            ).toMatchObject({ c: 0 });
        }
    });

    it('casts each elevation level as a contact and a wide diffuse shadow, with no edge', () => {
        const tokens = new Map([...buildStaticTokens()].map(([name, [, value]]) => [name, value]));
        expect(tokens.has('elevation-0')).toBe(false);
        const parts = (layer: string) =>
            layer.split(' ').map(part => Number(part.replace('px', '')));
        let previous = { y: 0, blur: 0, strength: 0 };
        for (const level of [1, 2, 3, 4, 5]) {
            const layers = (tokens.get(`elevation-${level}`) ?? '').split('), ');
            expect(layers.length).toBe(2);
            for (const layer of layers) expect(layer).toContain('var(--durusu-sys-shadow-color) ');
            // The contact shadow has no spread; the diffuse one is pulled in, so neither draws a
            // line.
            const [, , , contactSpread = 0] = parts(layers[0] ?? '');
            const [, y = 0, blur = 0, spread = 0] = parts(layers[1] ?? '');
            expect(contactSpread).toBe(0);
            expect(spread).toBeLessThan(0);
            // Each level's diffuse shadow falls further, wider and no lighter than the one below
            // it.
            const strength = Number(/(\d+(?:\.\d+)?)%/.exec(layers[1] ?? '')?.[1]);
            expect(y).toBeGreaterThan(previous.y);
            expect(blur).toBeGreaterThan(previous.blur);
            expect(strength).toBeGreaterThanOrEqual(previous.strength);
            previous = { y, blur, strength };
        }
    });

    it('lifts an overlay in dark mode only', () => {
        const tokens = tokenMap({});
        for (const level of [1, 2, 3, 4, 5]) expect(tokens.has(`surface-${level}`)).toBe(false);
        const halves = (name: string) =>
            /^light-dark\((.+?\)|white), (oklch\(([\d.]+)%[^)]*\))\)$/.exec(tokens.get(name) ?? '');
        const surface = halves('surface');
        const overlay = halves('surface-overlay');
        expect(overlay?.[1]).toBe(surface?.[1]);
        expect(Number(overlay?.[3])).toBeGreaterThan(Number(surface?.[3]) + 2);
    });

    it('draws edges in translucent on-surface: outline at 3:1, outline-subtle as a faint hairline', () => {
        const tokens = tokenMap({});
        const halves = (name: string) =>
            /^light-dark\((oklch\([^)]*\)), (oklch\([^)]*\))\)$/.exec(tokens.get(name) ?? '');
        expect(halves('outline')?.[1]).toMatch(/ \/ 0\.5\)$/);
        expect(halves('outline')?.[2]).toMatch(/ \/ 0\.4\)$/);
        expect(halves('outline-subtle')?.[1]).toMatch(/ \/ 0\.1\)$/);
        expect(halves('outline-subtle')?.[2]).toMatch(/ \/ 0\.1\)$/);
    });

    it('gives each feedback role the raw palette chosen for it, as if named for that role', () => {
        const tokens = tokenMap({});
        for (const role of STATUS_ROLES) {
            const named = tokenMap({ color: { [role]: FEEDBACK_PALETTES[role] } });
            for (const token of roleTokenNames(role))
                expect(tokens.get(token), token).toBe(named.get(token));
        }
    });

    it('emits every catalogued token for a complete root theme', () => {
        const names = resolveTheme({}).tokens.map(token => token.name);
        expect(names).toEqual([...TOKEN_CATALOG.keys()]);
    });

    it('emits only what a scope names, with the composites that read it', () => {
        const scope = resolveTheme({ font: { weight: { semibold: 650 } } }, { selector: '.brand' });
        const names = scope.tokens.map(token => token.name);
        expect(names).toContain('font-weight-semibold');
        expect(names).not.toContain('display-small-font-size');
        expect(names).not.toContain('primary');
    });

    it('derives every role of a scope from the keys it gives', () => {
        const names = resolveTheme(
            { color: { primary: 'violet' } },
            { selector: '.brand' }
        ).tokens.map(token => token.name);
        expect(names).toEqual(
            expect.arrayContaining(['primary', 'secondary', 'tertiary', 'surface', 'elevation-3'])
        );
    });

    it("sets a scope's colour scheme from its theme mode alone", () => {
        const scope = resolveTheme({ themeMode: 'dark' }, { selector: '.panel' });
        expect(scope.colorScheme).toBe('dark');
        expect(scope.tokens).toEqual([]);
    });

    it("keeps every role's contrast in both modes of every palette", () => {
        expect(() =>
            PALETTE_NAMES.forEach(name =>
                resolveTheme({ color: { primary: name } }, { strictContrast: true })
            )
        ).not.toThrow();
        expect(contrastRatio(WHITE, BLACK)).toBeCloseTo(21, 5);
    });
});

describe('validation', () => {
    it('fails on an unknown config key', () => {
        expect(() => resolveTheme({ colour: {} } as never)).toThrow(/unknown key, "colour"/);
    });

    it('fails on a key colour that is neither a palette nor a colour', () => {
        expect(() => resolveTheme({ color: { primary: 'violett' } })).toThrow(
            /neither a palette nor a colour/
        );
    });

    it('fails on a translucent key colour', () => {
        expect(() => resolveTheme({ color: { primary: '#7c3aed80' } })).toThrow(/translucent/);
    });

    it('suggests the names an unknown token was likely meant to be', () => {
        expect(() => themeOverrides({ 'radius-larg': '1rem' } as never)).toThrow(
            /Did you mean one of these: radius-lg/
        );
    });
});

describe('CSS', () => {
    it('declares the layer order first and keeps tokens in the tokens layer', () => {
        const css = compileTheme({});
        expect(
            css.startsWith(
                '@layer durusu.tokens, durusu.themes, durusu.base, durusu.components, durusu.utilities;'
            )
        ).toBe(true);
        expect(css).toContain('@layer durusu.tokens {');
        expect(css).toContain(":root[data-durusu-motion='reduced']");
    });

    it('puts a scope in the themes layer without the root switches', () => {
        const css = compileTheme(
            { color: { primary: 'teal' } },
            { selector: '.brand', layerOrder: false }
        );
        expect(css).toContain('@layer durusu.themes {');
        expect(css).not.toContain('data-color-scheme');
    });
});

describe('Tailwind adapter', () => {
    it('maps every theme variable to a system token and holds no value of its own', () => {
        for (const [, value] of tailwindMappings()) {
            const name = /^var\(--durusu-sys-([a-z0-9-]+)\)$/.exec(value)?.[1];
            expect(name && TOKEN_CATALOG.has(name), value).toBe(true);
        }
    });

    it("orders Durusu between Tailwind's base and its utilities", () => {
        expect(emitTailwindCss()).toContain('@layer theme, base, durusu, components, utilities;');
    });

    it("clears Tailwind's own values in a file of its own, loaded after Tailwind, and maps Durusu's again after the clears", () => {
        const strict = emitTailwindCss({ strict: true });
        // A layer statement after Tailwind's would put Durusu above the utilities.
        expect(strict).not.toContain('@layer');
        expect(strict).not.toContain('@custom-variant');
        const lines = strict.split('\n').filter(line => line.startsWith('  --'));
        const clears = lines.filter(line => line.endsWith('-*: initial;'));
        expect(clears.map(line => line.trim())).toEqual([
            '--color-*: initial;',
            '--font-*: initial;',
            '--font-weight-*: initial;',
            '--text-*: initial;',
            '--radius-*: initial;',
            '--shadow-*: initial;',
            '--ease-*: initial;'
        ]);
        expect(lines.slice(0, clears.length)).toEqual(clears);
        expect(lines.slice(clears.length)).toEqual(
            tailwindMappings().map(([variable, value]) => `  ${variable}: ${value};`)
        );
        expect(emitTailwindCss()).not.toContain('initial');
    });
});

describe('Sass API', () => {
    it('reads a token by name', () => {
        expect(
            compileSass("@use '@durusu/theming' as durusu;\na { color: durusu.token(primary); }")
        ).toContain('color: var(--durusu-sys-primary)');
    });

    it('fails on an unknown token with a suggestion', () => {
        expect(() =>
            compileSass("@use '@durusu/theming' as durusu;\na { color: durusu.token(primery); }")
        ).toThrow(/Did you mean one of these: primary/);
    });

    it('declares again the composites a scope changes', () => {
        const css = compileSass(
            "@use '@durusu/theming' as durusu;\n.brand { @include durusu.theme-overrides((shadow-color: black)); }"
        );
        expect(css).toContain('--durusu-sys-shadow-color: black');
        expect(css).toContain('--durusu-sys-elevation-1:');
    });

    it('builds the same root theme in one Sass line as the engine, for every palette as primary', () => {
        for (const name of Object.keys(PALETTES)) {
            const sassTokens = declared(
                compileSass(
                    `@use '@durusu/theming' as durusu;\n@include durusu.theme((color: (primary: durusu.$${name})));`
                )
            );
            expect(sassTokens, name).toEqual(
                declared(compileTheme({ color: { primary: name as never } }))
            );
        }
    }, 30_000);

    it('builds the same mixed and scoped themes in Sass as the engine', () => {
        const cases: Array<[string, ThemeConfig, CompileOptions?]> = [
            [
                '(color: (primary: durusu.$red, secondary: durusu.$teal, tertiary: durusu.$amber, surface: durusu.$stone, success: durusu.$lime, danger: durusu.$rose))',
                {
                    color: {
                        primary: 'red',
                        secondary: 'teal',
                        tertiary: 'amber',
                        surface: 'stone',
                        success: 'lime',
                        danger: 'rose'
                    }
                }
            ],
            [
                '(color: (primary: durusu.$indigo), theme-mode: dark)',
                { color: { primary: 'indigo' }, themeMode: 'dark' }
            ],
            [
                "(color: (primary: 'emerald'), theme-mode: light), '.brand'",
                {
                    color: { primary: 'emerald' },
                    themeMode: 'light'
                },
                { selector: '.brand' }
            ],
            ["(theme-mode: dark), '.panel'", { themeMode: 'dark' }, { selector: '.panel' }],
            [
                "(font: (family: (Inter, sans-serif))), '.prose'",
                { font: { family: ['Inter', 'sans-serif'] } },
                { selector: '.prose' }
            ]
        ];
        for (const [sassConfig, config, options] of cases) {
            const sassCss = compileSass(
                `@use '@durusu/theming' as durusu;\n@include durusu.theme(${sassConfig});`
            );
            expect(declared(sassCss), sassConfig).toEqual(declared(compileTheme(config, options)));
        }
    });

    it('writes the layer order once, ahead of every layer', () => {
        for (const source of [
            '@include durusu.theme();',
            '@include durusu.theme((color: (primary: durusu.$violet), theme-mode: dark));'
        ]) {
            const css = compileSass(`@use '@durusu/theming' as durusu;\n${source}`);
            expect(css.match(/@layer [^{;]*;/g), source).toEqual([
                '@layer durusu.tokens, durusu.themes, durusu.base, durusu.components, durusu.utilities;'
            ]);
            expect(css.trimStart().startsWith('@layer durusu.tokens, durusu.themes'), source).toBe(
                true
            );
        }
    });

    it('builds the default theme with no config', () => {
        expect(
            declared(compileSass("@use '@durusu/theming' as durusu;\n@include durusu.theme();"))
        ).toEqual(declared(compileTheme({})));
    });

    it('fails the build on a colour key that is no palette, pointing to the theme schematic for any other colour', () => {
        for (const value of ['brandish', '#7c3aed', '(500: #7c3aed, 700: #5b21b6)']) {
            expect(
                () =>
                    compileSass(
                        `@use '@durusu/theming' as durusu;\n@include durusu.theme((color: (primary: ${value})));`
                    ),
                value
            ).toThrow(/is not a palette[\s\S]*ng generate @durusu\/ui:theme --primary=/);
        }
    });

    it('builds the same themes from a generated palette map as the engine from the colour itself', () => {
        const maps = (colors: Record<string, string>): string =>
            `@use 'sass:string';\n@use '@durusu/theming' as durusu;\n${Object.entries(colors)
                .map(([name, color]) => `$${name}: ${emitSassPalette(color)};`)
                .join('\n')}\n`;
        for (const brand of [
            '#0b5fff',
            '#e4007c',
            '#1f7a3a',
            'rgb(250 200 20)',
            'oklch(0.35 0.08 250)',
            '#6b7280'
        ]) {
            const css = compileSass(
                `${maps({ brand })}@include durusu.theme((color: (primary: $brand)));`
            );
            expect(declared(css), brand).toEqual(
                declared(compileTheme({ color: { primary: brand } }))
            );
        }
        const cases: Array<[Record<string, string>, string, ThemeConfig, CompileOptions?]> = [
            [
                { brand: '#0b5fff', accent: '#ff6a00' },
                '(color: (primary: $brand, secondary: $accent, tertiary: durusu.$amber))',
                { color: { primary: '#0b5fff', secondary: '#ff6a00', tertiary: 'amber' } }
            ],
            [
                { brand: '#0b5fff', ok: '#2e7d32', bad: '#c62828' },
                '(color: (primary: $brand, success: $ok, danger: $bad), theme-mode: dark)',
                {
                    color: { primary: '#0b5fff', success: '#2e7d32', danger: '#c62828' },
                    themeMode: 'dark'
                }
            ],
            [
                { ground: '#78716c' },
                '(color: (primary: durusu.$violet, surface: $ground))',
                { color: { primary: 'violet', surface: '#78716c' } }
            ],
            [
                { brand: '#0b5fff', same: '#0b5fff' },
                '(color: (primary: $brand, data: (durusu.$red, $same)), theme-mode: dark)',
                { color: { primary: '#0b5fff', data: ['red', '#0b5fff'] }, themeMode: 'dark' }
            ],
            [
                { brand: '#e4007c' },
                "(color: (primary: $brand), theme-mode: light), '.brand'",
                { color: { primary: '#e4007c' }, themeMode: 'light' },
                { selector: '.brand' }
            ]
        ];
        for (const [colors, sassConfig, config, options] of cases) {
            const css = compileSass(`${maps(colors)}@include durusu.theme(${sassConfig});`);
            expect(declared(css), sassConfig).toEqual(declared(compileTheme(config, options)));
        }
    }, 30_000);

    it('names every palette by a variable, and takes its name as a string too', () => {
        const names = compileSass(
            `@use '@durusu/theming' as durusu;\n${Object.keys(PALETTES)
                .map(name => `.${name} { content: durusu.$${name}; }`)
                .join('\n')}`
        );
        for (const name of Object.keys(PALETTES))
            expect(names, name).toContain(`.${name} {\n  content: "${name}";`);
        const quoted = compileSass(
            "@use '@durusu/theming' as durusu;\n@include durusu.theme((color: (primary: 'orange')));"
        );
        expect(declared(quoted)).toEqual(
            declared(
                compileSass(
                    "@use '@durusu/theming' as durusu;\n@include durusu.theme((color: (primary: durusu.$orange)));"
                )
            )
        );
    });

    it('refuses a colour keyword, pointing to the palette variable of that name', () => {
        for (const keyword of ['orange', 'red', 'teal']) {
            expect(
                () =>
                    compileSass(
                        `@use '@durusu/theming' as durusu;\n@include durusu.theme((color: (primary: ${keyword})));`
                    ),
                keyword
            ).toThrow(new RegExp(`read as the CSS colour[\\s\\S]*durusu\\.\\$${keyword}`));
        }
    });

    it('wraps component rules in the components layer', () => {
        const css = compileSass(
            "@use '@durusu/theming/component';\n@include component.layer { .duc-x { color: red; } }"
        );
        expect(css).toContain('@layer durusu.components');
    });
});
