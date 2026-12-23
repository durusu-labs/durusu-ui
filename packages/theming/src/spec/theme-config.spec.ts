import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as sass from 'sass';
import { describe, expect, it } from 'vitest';
import { compileTheme, defineTheme, themeOverrides } from '../index.ts';
import type { ThemeConfig } from '../theme/config.ts';
import { resolveTheme, type ResolveOptions } from '../theme/theme.ts';

/** The package root. */
const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** Compiles Sass against the package's entry points. */
function compileSass(source: string): string {
    const importer: sass.FileImporter<'sync'> = {
        findFileUrl: url =>
            url === '@durusu/theming' || url.startsWith('@durusu/theming/')
                ? new URL(
                      `${pathToFileURL(packageRoot).href}${url.slice('@durusu/theming'.length)}`
                  )
                : null
    };
    return sass.compileString(source, { importers: [importer] }).css;
}

/** Every system and component token a stylesheet declares, the last of each winning. */
function declared(css: string): Record<string, string> {
    const tokens: Record<string, string> = {};
    const body = css.replace(/@property[^}]*\}/g, '');
    for (const match of body.matchAll(/(--(?:durusu-sys|duc)-[\w-]+|color-scheme):\s*([^;]+);/g)) {
        const [, name = '', value = ''] = match;
        tokens[name] = value.trim().replace(/"/g, "'");
    }
    return tokens;
}

/** A theme's system tokens by name. */
function tokens(config: ThemeConfig, options: ResolveOptions = {}): Map<string, string> {
    return new Map(resolveTheme(config, options).tokens.map(token => [token.name, token.value]));
}

/** A Sass theme() call, compiled, as a function a spec can expect to throw. */
function sassTheme(config: string, selector = ':root'): () => string {
    return () =>
        compileSass(
            `@use 'sass:map';\n@use '@durusu/theming' as durusu;\n@include durusu.theme(${config}, '${selector}');`
        );
}

describe('system tokens', () => {
    it('cap every duration token, so reduced motion shortens them all', () => {
        expect(tokens({}).get('duration-150')).toBe(
            'min(150ms, var(--durusu-sys-duration-cap, 150ms))'
        );
        expect([...tokens({}).keys()].filter(name => name.startsWith('duration-'))).toEqual([
            'duration-80',
            'duration-150',
            'duration-200',
            'duration-250',
            'duration-400',
            'duration-500',
            'duration-600',
            'duration-800',
            'duration-1000'
        ]);
    });

    it('register every duration token as a time, so a script reads it in milliseconds', () => {
        const css = compileTheme({});
        expect(css).toContain(
            "@property --durusu-sys-duration-250 {\n  syntax: '<time>';\n  inherits: true;\n  initial-value: 250ms;\n}"
        );
    });

    it('write the easing curves as tokens', () => {
        const values = tokens({});
        expect(values.get('easing-linear')).toBe('linear');
        expect(values.get('easing-move')).toBe('cubic-bezier(0.2, 0, 0, 1)');
        expect(values.get('easing-enter-emphasized')).toBe('cubic-bezier(0.05, 0.7, 0.1, 1)');
        const css = compileSass(
            "@use '@durusu/theming' as durusu;\n.a { transition: opacity durusu.token(duration-150) durusu.token(easing-move); }"
        );
        expect(css).toContain(
            'transition: opacity var(--durusu-sys-duration-150) var(--durusu-sys-easing-move)'
        );
    });

    it('write no spacing, corner role or edge tokens: components carry their own lengths', () => {
        const css = compileTheme({});
        for (const gone of [
            '--durusu-sys-spacing-',
            '--durusu-sys-radius-control',
            '--durusu-sys-radius-container',
            '--durusu-sys-outline-width',
            '--durusu-sys-focus-ring',
            '--durusu-sys-shadow-1'
        ])
            expect(css, gone).not.toContain(gone);
        expect(css).toContain('--durusu-sys-radius-lg:');
        expect(css).toContain('--durusu-sys-elevation-1:');
    });
});

describe('theme keys', () => {
    it('each write the tokens they are named after', () => {
        const theme = tokens(
            {
                font: {
                    family: 'Inter',
                    weight: { bold: 800 }
                },
                elevation: { 1: '0 1px 2px red', 3: 2 }
            },
            { selector: '.x' }
        );
        expect(Object.fromEntries(theme)).toMatchObject({
            'font-family': 'Inter',
            'font-weight-bold': '800',
            'elevation-1': '0 1px 2px red',
            'elevation-3': 'var(--durusu-sys-elevation-2)'
        });
    });

    it('take the colour scheme from `themeMode`: system, light or dark', () => {
        expect(compileTheme({ themeMode: 'light' })).toContain('color-scheme: light');
        expect(compileTheme({ themeMode: 'dark' })).toContain('color-scheme: dark');
        expect(compileTheme({})).toContain('color-scheme: light dark');
        expect(() => compileTheme({ themeMode: 'auto' as never })).toThrow(/theme mode/);
    });
});

describe('a shared look', () => {
    it('is a theme merged with map.deep-merge in Sass and an object spread in TypeScript', () => {
        const house = defineTheme({
            color: { primary: 'orange' },
            font: { family: ['Inter', 'sans-serif'] },
            elevation: { 1: 4, 2: 3 }
        });
        const css = sassTheme(
            `map.deep-merge(
  (color: (primary: durusu.$orange), font: (family: (Inter, sans-serif)), elevation: (1: 4, 2: 3)),
  (color: (primary: durusu.$indigo), elevation: (1: 2))
)`,
            '.house'
        )();
        expect(declared(css)).toEqual(
            declared(
                compileTheme(
                    {
                        ...house,
                        color: { ...house.color, primary: 'indigo' },
                        elevation: { ...house.elevation, 1: 2 }
                    },
                    { selector: '.house' }
                )
            )
        );
    });
});

describe('Sass and the engine', () => {
    it('build the same tokens in Sass as in the engine for a theme written out', () => {
        const css = sassTheme(
            `(
  theme-mode: light,
  color: (primary: durusu.$violet),
  font: (family: Georgia),
  elevation: (1: '0 1px 2px red', 3: 2)
)`,
            '.scope'
        )();
        expect(declared(css)).toEqual(
            declared(
                compileTheme(
                    {
                        themeMode: 'light',
                        color: { primary: 'violet' },
                        font: { family: 'Georgia' },
                        elevation: { 1: '0 1px 2px red', 3: 2 }
                    },
                    { selector: '.scope' }
                )
            )
        );
    });
});

describe('theme overrides', () => {
    it('set system tokens by name, the same in Sass and TypeScript, with every token built from them', () => {
        const overrides = {
            'opacity-hover': 0.06,
            'radius-md': '4px',
            'font-weight-bold': 800,
            'shadow-color': 'black'
        };
        const css = compileSass(
            "@use '@durusu/theming' as durusu;\n.calm { @include durusu.theme-overrides((opacity-hover: 0.06, radius-md: 4px, font-weight-bold: 800, shadow-color: black)); }"
        );
        const ts = themeOverrides(overrides, { selector: '.calm' });
        expect(declared(css)).toEqual(declared(ts));
        expect(ts).toContain('--durusu-sys-opacity-hover: 0.06');
        expect(ts).toContain('--durusu-sys-font-weight-bold: 800');
        expect(ts).toContain('--durusu-sys-elevation-2:');
        expect(ts).not.toContain('@layer');
    });

    it('fail on a name that is not a system token, in both APIs', () => {
        expect(() => themeOverrides({ nope: 1 } as never)).toThrow(/"nope" is not a system token/);
        expect(() =>
            compileSass(
                "@use '@durusu/theming' as durusu;\nhtml { @include durusu.theme-overrides((nope: 1)); }"
            )
        ).toThrow(/"nope" is not a system token/);
    });
});

describe('a theme that is wrong', () => {
    it('fails on an unknown key, level or theme mode, in both APIs', () => {
        expect(() => compileTheme({ elevation: { 6: 1 } } as never)).toThrow(/unknown key, "6"/);
        expect(() => compileTheme({ themeMode: 'dim' as never })).toThrow(/theme mode/);
        expect(sassTheme('(elevation: (6: 1))')).toThrow(/unknown key, "6"/);
        for (const value of [0, 'none'] as const) {
            expect(() => compileTheme({ elevation: { 1: value } } as never)).toThrow(
                /always casts a shadow/
            );
            expect(sassTheme(`(elevation: (1: ${value}))`)).toThrow(/always casts a shadow/);
        }
        expect(sassTheme('(theme-mode: dim)')).toThrow(/theme mode/);
    });

    it('names the allowed keys for a key it does not know, in both APIs', () => {
        for (const key of ['typography', 'tokens', 'extends', 'primary']) {
            expect(() => compileTheme({ [key]: {} } as never), key).toThrow(
                /unknown key, ".*"\. Use one of themeMode, color, font, elevation/
            );
            expect(sassTheme(`(${key}: ())`), key).toThrow(
                /unknown key, ".*"\. Use one of theme-mode, color, font, elevation/
            );
        }
    });
});

describe('data colours', () => {
    /** A theme compiled in Sass, the same config written as a Sass map. */
    function sassThemeCss(config: string, selector = ':root'): string {
        return compileSass(
            `@use '@durusu/theming' as durusu;\n@include durusu.theme(${config}, '${selector}');`
        );
    }

    /** The data colours a stylesheet declares. */
    function data(css: string): Record<string, string> {
        return Object.fromEntries(
            Object.entries(declared(css)).filter(([name]) => /^--durusu-sys-data-\d$/.test(name))
        );
    }

    it('give eight, the first being primary itself', () => {
        const theme = tokens({});
        for (let index = 1; index <= 8; index += 1) expect(theme.has(`data-${index}`)).toBe(true);
        expect(theme.has('data-9')).toBe(false);
        expect(theme.get('data-1')).toBe(theme.get('primary'));
        expect(tokens({ color: { primary: 'violet' } }).get('data-1')).toBe(
            tokens({ color: { primary: 'violet' } }).get('primary')
        );
    });

    it('follow the engine order from primary, so every theme has eight different hues', () => {
        const cyan = tokens({});
        const values = [1, 2, 3, 4, 5, 6, 7, 8].map(index => cyan.get(`data-${index}`));
        expect(new Set(values).size).toBe(8);
        // Violet's own place is taken by primary, so the order starts there: orange follows it.
        const violet = tokens({ color: { primary: 'violet' } });
        expect(violet.get('data-2')).toBe(cyan.get('data-8'));
    });

    it('take the colours a theme gives first, each in the place of its nearest hue', () => {
        const given = tokens({ color: { data: ['pink', 'blue'] } });
        const values = [1, 2, 3, 4, 5, 6, 7, 8].map(index => given.get(`data-${index}`));
        expect(new Set(values).size).toBe(8);
        expect(given.get('data-3')).toBe(tokens({}).get('primary'));
    });

    it('are the same in Sass and TypeScript, on the root and in a scope', () => {
        expect(data(sassThemeCss('()'))).toEqual(data(compileTheme({})));
        expect(
            data(
                sassThemeCss(
                    '(color: (primary: durusu.$violet, data: (durusu.$violet, durusu.$amber)))'
                )
            )
        ).toEqual(data(compileTheme({ color: { primary: 'violet', data: ['violet', 'amber'] } })));
        expect(data(sassThemeCss('(color: (data: durusu.$pink))', '.x'))).toEqual(
            data(compileTheme({ color: { data: ['pink'] } }, { selector: '.x' }))
        );
    });

    it('in a scope, follow primary when it changes, and are only the ones given otherwise', () => {
        expect(
            Object.keys(data(compileTheme({ color: { primary: 'rose' } }, { selector: '.x' })))
        ).toHaveLength(8);
        expect(
            Object.keys(data(compileTheme({ color: { data: ['pink'] } }, { selector: '.x' })))
        ).toEqual(['--durusu-sys-data-1']);
    });

    it('fail on an empty list, more than eight, or something that is not a colour, in both APIs', () => {
        for (const wrong of [[], Array(9).fill('blue')]) {
            expect(() => compileTheme({ color: { data: wrong } })).toThrow(/1 to 8 key colours/);
        }
        expect(() => compileTheme({ color: { data: ['nope'] } })).toThrow(
            /"nope", given for "data-1"/
        );
        expect(() => sassThemeCss('(color: (data: (durusu.$blue, nope)))')).toThrow(
            /is not a palette/
        );
        expect(() => sassThemeCss('(color: (data: ()))')).toThrow(/1 to 8 palettes/);
    });

    it('give primary itself for a data colour written as the same colour as primary', () => {
        for (const type of ['light', 'dark'] as const) {
            const css = compileTheme({
                themeMode: type,
                color: { primary: '#0b5fff', data: ['red', 'rgb(11 95 255)'] }
            });
            expect(data(css)['--durusu-sys-data-2'], type).toBe(
                declared(css)['--durusu-sys-primary']
            );
        }
    });
});

describe('keys left out', () => {
    it('treat a key set to `undefined` in TypeScript, or `null` in Sass, as not given, so a default is never hidden', () => {
        const spread = {
            themeMode: undefined,
            color: { primary: undefined, danger: undefined, data: undefined },
            font: { family: undefined, weight: { bold: undefined } },
            elevation: { 1: undefined }
        };
        expect(compileTheme(spread)).toBe(compileTheme({}));
        expect(compileTheme({ color: { primary: { 500: undefined, 600: '#7c3aed' } } })).toBe(
            compileTheme({ color: { primary: { 600: '#7c3aed' } } })
        );
        expect(() => compileTheme({ color: { primary: { 600: undefined } } })).toThrow(/is empty/);
        expect(
            declared(
                sassTheme(
                    '(theme-mode: null, color: (primary: null, danger: null, data: null), font: (family: null, weight: (bold: null)), elevation: (1: null))'
                )()
            )
        ).toEqual(declared(compileTheme({})));
        expect(themeOverrides({ 'radius-md': undefined, 'radius-lg': '9px' })).toBe(
            themeOverrides({ 'radius-lg': '9px' })
        );
        expect(
            compileSass(
                "@use '@durusu/theming' as durusu;\n.a { @include durusu.theme-overrides((radius-md: null, radius-lg: 9px)); }"
            )
        ).not.toContain('radius-md');
    });
});

describe('the font of a theme', () => {
    /** The font family a scope declares. */
    const family = (css: string): string | undefined => declared(css)['--durusu-sys-font-family'];

    it('quotes a name of more than one word and takes a stack written as one string as it is, in both APIs', () => {
        const scope = { selector: '.x' };
        expect(
            family(compileTheme({ font: { family: ['Segoe UI', 'Inter', 'sans-serif'] } }, scope))
        ).toBe("'Segoe UI', Inter, sans-serif");
        expect(family(sassTheme("(font: (family: ('Segoe UI', Inter, sans-serif)))", '.x')())).toBe(
            "'Segoe UI', Inter, sans-serif"
        );
        expect(
            family(compileTheme({ font: { family: 'Inter, system-ui, sans-serif' } }, scope))
        ).toBe('Inter, system-ui, sans-serif');
        expect(family(sassTheme("(font: (family: 'Inter, system-ui, sans-serif'))", '.x')())).toBe(
            'Inter, system-ui, sans-serif'
        );
        expect(compileTheme({ font: { family: ['A "B" C', "'Open Sans'"] } }, scope)).toContain(
            `--durusu-sys-font-family: "A \\"B\\" C", 'Open Sans';`
        );
    });

    it('fails on a stack that is empty or not names, in both APIs', () => {
        for (const wrong of ['', ' ', [], [''], ['Inter', 5], 5, {}]) {
            expect(
                () => compileTheme({ font: { family: wrong as never } }),
                JSON.stringify(wrong)
            ).toThrow(/`font.family` is one font stack/);
        }
        for (const wrong of ["''", '()', '5', '(Inter, 5)']) {
            expect(sassTheme(`(font: (family: ${wrong}))`), wrong).toThrow(
                /`font.family` is one font stack/
            );
        }
    });

    it('fails on a weight that is not a number from 1 to 1000, or a weight name it does not know, in both APIs', () => {
        for (const wrong of [0, 1001, -400, Number.NaN, Number.POSITIVE_INFINITY, '700', null]) {
            expect(
                () => compileTheme({ font: { weight: { bold: wrong as never } } }),
                String(wrong)
            ).toThrow(/Font weight "bold" is .*Give a number from 1 to 1000/);
        }
        expect(() => compileTheme({ font: { weight: { bold: Number.NaN } } })).toThrow(/is NaN/);
        expect(() => compileTheme({ font: { weight: null as never } })).toThrow(
            /must be an object/
        );
        expect(() => compileTheme({ font: { weight: { heavy: 900 } as never } })).toThrow(
            /unknown key, "heavy"/
        );
        for (const wrong of ['0', '1001', '700px', "'bold'", '()']) {
            expect(sassTheme(`(font: (weight: (bold: ${wrong})))`), wrong).toThrow(
                /Font weight "bold" is .*Give a number from 1 to 1000/
            );
        }
        expect(sassTheme('(font: (weight: (heavy: 900)))')).toThrow(/unknown key, "heavy"/);
        expect(sassTheme('(font: (weight: bold))')).toThrow(/must be a map/);
        expect(compileTheme({ font: { weight: { bold: 650.5 } } })).toContain(
            '--durusu-sys-font-weight-bold: 650.5;'
        );
    });
});

describe('the elevation of a theme', () => {
    it('takes a level as a number or as text, and fails on any other bare number or `none`, in both APIs', () => {
        expect(
            tokens({ elevation: { 1: '2' as never } }, { selector: '.x' }).get('elevation-1')
        ).toBe('var(--durusu-sys-elevation-2)');
        expect(declared(sassTheme("(elevation: (1: '2'))", '.x')())).toEqual({
            '--durusu-sys-elevation-1': 'var(--durusu-sys-elevation-2)'
        });
        for (const wrong of [1.5, 6, -1, '0', 'NONE', ' none ', '-0.5']) {
            expect(() => compileTheme({ elevation: { 1: wrong as never } }), String(wrong)).toThrow(
                /always casts a shadow/
            );
        }
        for (const wrong of ['1.5', '6', '-1', 'NONE']) {
            expect(sassTheme(`(elevation: (1: ${wrong}))`), wrong).toThrow(/always casts a shadow/);
        }
    });

    it('fails on a level that names itself, straight or through other levels, in both APIs', () => {
        for (const [config, sassConfig] of [
            [{ 3: 3 }, '(3: 3)'],
            [{ 1: 2, 2: 1 }, '(1: 2, 2: 1)'],
            [{ 1: 2, 2: 3, 3: 4, 4: 5, 5: 1 }, '(1: 2, 2: 3, 3: 4, 4: 5, 5: 1)']
        ] as const) {
            expect(() => compileTheme({ elevation: config as never }), sassConfig).toThrow(
                /comes back to level \d itself/
            );
            expect(sassTheme(`(elevation: ${sassConfig})`), sassConfig).toThrow(
                /comes back to level \d itself/
            );
        }
        // A chain that ends at a shadow is fine.
        expect(
            Object.fromEntries(
                tokens({ elevation: { 1: 2, 2: 3, 3: '0 0 1px red' } }, { selector: '.x' })
            )
        ).toEqual({
            'elevation-1': 'var(--durusu-sys-elevation-2)',
            'elevation-2': 'var(--durusu-sys-elevation-3)',
            'elevation-3': '0 0 1px red'
        });
    });
});

describe('where a theme goes', () => {
    it('reads `:root` and `html` as the root in any letter case, in both APIs', () => {
        for (const selector of [':ROOT', 'HTML', ' html ']) {
            expect(compileTheme({}, { selector }), selector).toBe(compileTheme({}));
        }
        expect(declared(sassTheme('()', 'HTML')())).toEqual(declared(compileTheme({})));
    });

    it('fails on a selector that is empty or not text, in both APIs and for overrides too', () => {
        for (const selector of ['', '  ', 5, null, {}]) {
            expect(
                () => compileTheme({}, { selector: selector as never }),
                JSON.stringify(selector)
            ).toThrow(/The selector must be a CSS selector/);
            expect(
                () => themeOverrides({ 'radius-md': '1px' }, { selector: selector as never }),
                JSON.stringify(selector)
            ).toThrow(/The selector must be a CSS selector/);
        }
        expect(sassTheme('()', '')).toThrow(/The selector must be a CSS selector/);
    });

    it('prints a theme mode written in quotes in Sass without them', () => {
        const css = sassTheme("(theme-mode: 'dark')", '.night')();
        expect(css).toContain('color-scheme: dark;');
        expect(css).not.toContain('"dark"');
    });
});

describe('overrides that are wrong', () => {
    it('write no rule when they name no token', () => {
        expect(themeOverrides({})).toBe('');
    });

    it('fail on a value that is not a CSS value, in both APIs', () => {
        for (const wrong of ['', ' ', true, {}, [], Number.NaN]) {
            expect(
                () => themeOverrides({ 'radius-md': wrong as never }),
                JSON.stringify(wrong)
            ).toThrow(/Token "radius-md" is .*not a CSS value/);
        }
        for (const wrong of ["''", 'true', '()', '(a: b)']) {
            expect(
                () =>
                    compileSass(
                        `@use '@durusu/theming' as durusu;\n.a { @include durusu.theme-overrides((radius-md: ${wrong})); }`
                    ),
                wrong
            ).toThrow(/Token "radius-md" is .*not a CSS value/);
        }
    });
});

describe('colours written in code', () => {
    it('fail when a channel is out of its range, rather than being read as another colour', () => {
        for (const wrong of [
            { l: 60, c: 0.1, h: 20 },
            { l: -0.1, c: 0.1, h: 20 },
            { l: 0.5, c: -0.1, h: 20 },
            { l: 0.5, c: 0.1, h: 20, alpha: 2 },
            { l: 0.5, c: 0.1, h: Number.NaN },
            { l: '0.5', c: 0.1, h: 20 }
        ]) {
            expect(
                () => compileTheme({ color: { primary: wrong as never } }),
                JSON.stringify(wrong)
            ).toThrow(/is not a colour\. Channels written in code are numbers/);
        }
        expect(compileTheme({ color: { primary: { l: 0.5, c: 0.1, h: 380, alpha: 1 } } })).toBe(
            compileTheme({ color: { primary: { l: 0.5, c: 0.1, h: 20, alpha: 1 } } })
        );
    });

    it('clamp a lightness written past its range in CSS, as a browser does', () => {
        expect(compileTheme({ color: { primary: 'oklch(150% 0 0)' } })).toBe(
            compileTheme({ color: { primary: 'oklch(100% 0 0)' } })
        );
        expect(compileTheme({ color: { primary: 'oklch(-20% 0 0)' } })).toBe(
            compileTheme({ color: { primary: 'oklch(0% 0 0)' } })
        );
    });
});

describe('a banner', () => {
    it('cannot end its own comment early', () => {
        const css = compileTheme({}, { banner: 'made */ body { display: none } /*' });
        expect(css.startsWith('/* made * / body { display: none } /* */\n')).toBe(true);
    });
});

describe('a root theme of one mode', () => {
    it('has no colour scheme switches, in both APIs, since its colours cannot follow them', () => {
        for (const type of ['light', 'dark'] as const) {
            const css = sassTheme(`(theme-mode: ${type})`)();
            expect(css, type).not.toContain('data-color-scheme');
            expect(compileTheme({ themeMode: type }), type).not.toContain('data-color-scheme');
            expect(declared(css), type).toEqual(declared(compileTheme({ themeMode: type })));
        }
        const system = sassTheme('()')();
        expect(system).toContain('[data-color-scheme=light]');
        expect(system).toContain('[data-color-scheme=dark]');
        expect(compileTheme({})).toContain("[data-color-scheme='dark']");
    });
});

describe('a message about a value', () => {
    it('names the value, whatever kind it is', () => {
        expect(() => themeOverrides({ 'radius-md': 10n as never })).toThrow(
            /Token "radius-md" is 10, which is not a CSS value/
        );
        expect(() => compileTheme({ font: { weight: { bold: 10n as never } } })).toThrow(
            /Font weight "bold" is 10\./
        );
        expect(() => compileTheme({ elevation: { 1: Symbol('lift') as never } })).toThrow(
            /elevation\.1 is Symbol\(lift\)/
        );
        const loop: Record<string, unknown> = {};
        loop['self'] = loop;
        expect(() => themeOverrides({ 'radius-md': loop as never })).toThrow(/not a CSS value/);
    });
});
