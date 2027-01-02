// @vitest-environment node
// Compiles the common styles with Sass and checks what they write.
// Every component stylesheet that uses them must also compile without a warning or deprecation.

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as sass from 'sass';
import { describe, expect, it } from 'vitest';

const STYLES = dirname(fileURLToPath(import.meta.url));
const UI_ROOT = join(STYLES, '..', '..');
const PACKAGES = join(UI_ROOT, '..');

/** Resolves the Sass entries of the workspace's own packages to their source. */
const importer: sass.FileImporter<'sync'> = {
    findFileUrl(url) {
        if (url === '@durusu/base') return pathToFileURL(join(PACKAGES, 'base', '_index.scss'));
        if (url === '@durusu/ui') return pathToFileURL(join(UI_ROOT, '_index.scss'));
        if (url === '@durusu/theming' || url.startsWith('@durusu/theming/'))
            return pathToFileURL(join(PACKAGES, url.slice('@durusu/'.length)));
        return null;
    }
};

/** Compiles Sass written beside the common styles, failing on any warning or deprecation. */
function compile(source: string): string {
    const warnings: string[] = [];
    const result = sass.compileString(source, {
        url: pathToFileURL(join(STYLES, 'spec.scss')),
        importers: [importer],
        style: 'expanded',
        logger: {
            warn: (message, options) =>
                warnings.push(`${options.deprecation ? 'deprecation: ' : ''}${message}`),
            debug: () => undefined
        }
    });
    expect(warnings).toEqual([]);
    return result.css;
}

/** The declarations of the rule whose selector is exactly the one given. */
function declarations(css: string, selector: string): Record<string, string> {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = new RegExp(`(?:^|\\n)${escaped} \\{([^}]*)\\}`).exec(css);
    if (!match) throw Error(`No rule for ${selector} in:\n${css}`);
    const entries = (match[1] ?? '')
        .split(';')
        .map(line => line.trim())
        .filter(Boolean)
        .map(line => {
            const colon = line.indexOf(':');
            return [line.slice(0, colon).trim(), line.slice(colon + 1).trim()] as const;
        });
    return Object.fromEntries(entries);
}

describe('vendor prefixes', () => {
    it('writes each property with the prefixes it still needs, and others as they are', () => {
        const css = compile(`
            @use 'vendor-prefixes' as vendor;
            .user { @include vendor.prefix('user-select', none); }
            .tap { @include vendor.prefix('tap-highlight-color', transparent); }
            .other { @include vendor.prefix('gap', 4px); }
        `);
        expect(declarations(css, '.user')).toEqual({
            '-webkit-user-select': 'none',
            'user-select': 'none'
        });
        expect(declarations(css, '.tap')).toEqual({ '-webkit-tap-highlight-color': 'transparent' });
        expect(declarations(css, '.other')).toEqual({ gap: '4px' });
    });

    it('draws one scrollbar: a 6px thumb 4px in, with hover and active colours only when given', () => {
        const plain = compile(
            `@use 'vendor-prefixes' as vendor; .list { @include vendor.scrollbar-style(gray); }`
        );
        expect(plain).toMatch(
            /@supports not selector\(::-webkit-scrollbar\) \{\s*\.list \{\s*scrollbar-width: thin;\s*scrollbar-color: gray transparent;/
        );
        expect(plain).not.toContain(':hover');
        expect(plain).not.toContain(':active');
        const states = compile(
            `@use 'vendor-prefixes' as vendor; .list { @include vendor.scrollbar-style(gray, $hover-thumb-color: black, $active-thumb-color: red); }`
        );
        // WebKit and Chromium: the pseudo-elements, which `scrollbar-color` would switch off.
        expect(states).toMatch(
            /@supports selector\(::-webkit-scrollbar\) \{\s*\.list::-webkit-scrollbar \{\s*width: calc\(var\(--duc-scrollbar-thumb-size, 6px\) \+ 2 \* var\(--duc-scrollbar-inset, 4px\)\);/
        );
        expect(states).toMatch(
            /\.list::-webkit-scrollbar-thumb \{\s*border: var\(--duc-scrollbar-inset, 4px\) solid transparent;\s*border-radius: calc\(var\(--duc-scrollbar-thumb-size, 6px\) \/ 2 \+ var\(--duc-scrollbar-inset, 4px\)\);\s*background-clip: padding-box;\s*background-color: gray;/
        );
        expect(states).toMatch(
            /\.list:hover::-webkit-scrollbar-thumb \{\s*background-color: black;/
        );
        expect(states).toMatch(
            /\.list::-webkit-scrollbar-thumb:hover, \.list::-webkit-scrollbar-thumb:active \{\s*background-color: red;/
        );
        expect(states).toMatch(/\.list:hover \{\s*scrollbar-color: black transparent;/);
    });

    it('takes the padding of a list of rows out of the space between the thumb and the rows', () => {
        const css = compile(
            `@use 'vendor-prefixes' as vendor; .list { @include vendor.scrollbar-style(gray, $inset: 4px, $thumb-size: 6px, $content-padding: 1px); }`
        );
        expect(css).toMatch(/\.list::-webkit-scrollbar:vertical \{\s*width: 13px;/);
        expect(css).toMatch(
            /\.list::-webkit-scrollbar-thumb:vertical \{\s*border-inline-width: 3px 4px;/
        );
    });
});

describe('shape', () => {
    it('keeps an inset piece concentric with its corner, never below radius-sm in a round frame', () => {
        const css = compile(`
            @use 'shape';
            .a { r: shape.inner-radius(12px, 4px); }
            .b { r: shape.inner-radius(4px, 8px); }
            .c { r: shape.inner-radius(var(--radius), 4px); }
            .d { r: shape.capped-radius(var(--radius), 20px); }
        `);
        const floor = 'var(--durusu-sys-radius-sm)';
        expect(declarations(css, '.a')['r']).toBe(`max(min(12px, ${floor}), 8px)`);
        expect(declarations(css, '.b')['r']).toBe(`max(min(4px, ${floor}), -4px)`);
        expect(declarations(css, '.c')['r']).toBe(
            `max(min(var(--radius), ${floor}), var(--radius) - 4px)`
        );
        expect(declarations(css, '.d')['r']).toBe('min(var(--radius), 20px)');
    });
});

describe('sizes', () => {
    it('gives each control step its height, padding and icons', () => {
        const css = compile(`
            @use 'sizes';
            @each $size in small, medium, large {
                .#{$size} {
                    h: sizes.control($size, height);
                    p: sizes.control($size, padding-inline);
                    i: sizes.control($size, icon);
                    a: sizes.control($size, icon-only);
                }
            }
        `);
        expect(declarations(css, '.small')).toMatchObject({
            h: '2rem',
            p: '12px',
            i: '1rem',
            a: '1.25rem'
        });
        expect(declarations(css, '.medium')).toMatchObject({
            h: '2.25rem',
            p: '16px',
            i: '1.25rem',
            a: '1.5rem'
        });
        expect(declarations(css, '.large')).toMatchObject({
            h: '2.5rem',
            p: '20px',
            i: '1.5rem',
            a: '1.75rem'
        });
    });

    it('darkens chosen text in the light scheme only, from the system roles', () => {
        const css = compile(`
            @use '@durusu/theming/component';
            @use 'color';
            .a { color: color.primary-text-color(component.system-tokens()); }
        `);
        expect(declarations(css, '.a')['color']).toBe(
            'light-dark(color-mix(in oklab, var(--durusu-sys-primary), var(--durusu-sys-on-surface) 20%), var(--durusu-sys-primary))'
        );
    });

    it('gives a control one type role at every size', () => {
        const css = compile(`@use 'sizes'; .a { t: sizes.$control-type-role; }`);
        expect(declarations(css, '.a')['t']).toBe('label-medium');
        expect(() => compile(`@use 'sizes'; .a { t: sizes.control(small, type-role); }`)).toThrow(
            /not a control value/
        );
    });

    it('refuses a size outside small, medium and large', () => {
        expect(() =>
            compile(`@use 'sizes'; .a { h: sizes.control(extra-large, height); }`)
        ).toThrow(/not a size/);
    });

    it('grows a hit area on any coarse pointer, never smaller than the element', () => {
        const css = compile(`
            @use 'sizes';
            .a { position: relative; @include sizes.touch-target($block-size: 40px); }
        `);
        expect(css).toMatch(/@media \(any-pointer: coarse\)/);
        expect(css).toMatch(
            /\.a::after \{[^}]*inline-size: max\(100%, 2\.75rem\);\s*block-size: max\(100%, 40px\);/
        );
    });
});

describe('overlay panels', () => {
    it('styles a row unselectable in every browser, rounded inside the panel', () => {
        const css = compile(
            `@use 'overlay-panel' as panel; .row { @include panel.row(2.5rem, 12px, 8px); }`
        );
        const row = declarations(css, '.row');
        expect(row['-webkit-user-select']).toBe('none');
        expect(row['user-select']).toBe('none');
        expect(row['border-radius']).toBe('var(--duc-panel-inner-radius, 0px)');
        expect(row['min-height']).toBe('2.5rem');
    });

    it('turns the tap highlight off on a row, which tints itself for a press', () => {
        const css = compile(
            `@use 'overlay-panel' as panel; .row { @include panel.row(2.5rem, 12px, 8px); }`
        );
        expect(declarations(css, '.row')['-webkit-tap-highlight-color']).toBe('transparent');
    });

    it("mixes a row's state layer into its ground in one colour", () => {
        const css = compile(`
            @use 'overlay-panel' as panel;
            .a { background-color: panel.row-tint(currentColor, var(--hover)); }
            .b { background-color: panel.row-tint(currentColor, 0.1, var(--tint)); }
        `);
        expect(declarations(css, '.a')['background-color']).toBe(
            'color-mix(in srgb, currentColor calc(var(--hover) * 100%), transparent)'
        );
        expect(declarations(css, '.b')['background-color']).toBe(
            'color-mix(in srgb, currentColor 10%, var(--tint))'
        );
    });

    it('builds the option panel from slots, rising from its trigger', () => {
        const css = compile(`
            @use 'sass:meta';
            @use 'overlay-panel' as panel;
            @function slot($name) { @return var(--duc-test-#{$name}); }
            @include panel.option-panel('.duc-test', panel.option-panel-slots(meta.get-function('slot')));
        `);
        expect(css).not.toContain('--_');
        const surface = declarations(css, '.duc-test__surface');
        expect(surface['translate']).toBe('0px calc(-1 * var(--duc-test-enter-distance))');
        expect(declarations(css, '.duc-test__panel--above .duc-test__surface')['translate']).toBe(
            '0px var(--duc-test-enter-distance)'
        );
        expect(surface['max-block-size']).toContain('var(--duc-test-panel-max-height)');
        expect(declarations(css, '.duc-test__list')['--duc-panel-inner-radius']).toBe(
            'max(min(var(--duc-test-panel-border-radius), var(--durusu-sys-radius-md)), var(--duc-test-panel-border-radius) - var(--duc-test-panel-padding))'
        );
        // Reduced motion keeps the fade and drops the rise.
        expect(css).toMatch(
            /prefers-reduced-motion[\s\S]*\.duc-test__surface[\s\S]*translate: none/
        );
    });
});

describe('shared tokens', () => {
    it('reads a token as its shared custom property over the default', () => {
        const css = compile(`
            @use '../panel-tokens' as panel;
            @use '../focus-ring-tokens' as focus-ring;
            @use '../scrollbar-tokens' as scrollbar;
            .a {
                radius: panel.token(border-radius);
                offset: panel.token(offset);
                ring: focus-ring.token(width);
                ring-color: focus-ring.token(color);
                thumb: scrollbar.token(thumb-size);
            }
        `);
        expect(declarations(css, '.a')).toEqual({
            radius: 'var(--duc-panel-border-radius, var(--durusu-sys-radius-lg))',
            offset: 'var(--duc-panel-offset, 2px)',
            ring: 'var(--duc-focus-ring-width, 2px)',
            'ring-color': 'var(--duc-focus-ring-color, var(--durusu-sys-primary))',
            thumb: 'var(--duc-scrollbar-thumb-size, 6px)'
        });
    });

    it('writes overrides from the package entry, under the selector they are in', () => {
        const css = compile(`
            @use '@durusu/ui' as ui;
            .dense {
                @include ui.panel-overrides((border-radius: 4px, offset: 0px));
                @include ui.focus-ring-overrides((width: 3px));
                @include ui.scrollbar-overrides((thumb-size: 8px));
            }
        `);
        expect(declarations(css, '.dense')).toEqual({
            '--duc-panel-border-radius': '4px',
            '--duc-panel-offset': '0px',
            '--duc-focus-ring-width': '3px',
            '--duc-scrollbar-thumb-size': '8px'
        });
    });

    it('refuses an override of a token that does not exist', () => {
        expect(() =>
            compile(`
                @use '@durusu/ui' as ui;
                .a { @include ui.panel-overrides((corner: 4px)); }
            `)
        ).toThrow(/corner/);
    });
});

describe('every component stylesheet that uses the common styles', () => {
    /** Component stylesheets beside common that use one of its files. */
    function componentStylesheets(): string[] {
        return readdirSync(UI_ROOT, { withFileTypes: true })
            .filter(entry => entry.isDirectory() && entry.name !== 'common')
            .flatMap(entry =>
                readdirSync(join(UI_ROOT, entry.name))
                    .filter(file => file.endsWith('.scss'))
                    .map(file => join(UI_ROOT, entry.name, file))
            )
            .filter(file => readFileSync(file, 'utf8').includes('common/styles/'));
    }

    it.skipIf(componentStylesheets().length === 0)(
        'compiles without a warning or deprecation',
        () => {
            const failures: string[] = [];
            for (const file of componentStylesheets()) {
                const warnings: string[] = [];
                try {
                    sass.compile(file, {
                        importers: [importer],
                        loadPaths: [join(process.cwd(), 'node_modules')],
                        logger: {
                            warn: (message, options) => {
                                if (options.deprecation) warnings.push(message);
                            },
                            debug: () => undefined
                        }
                    });
                } catch (error) {
                    failures.push(`${file}: ${String(error).split('\n')[0]}`);
                }
                for (const warning of warnings) failures.push(`${file}: ${warning.split('\n')[0]}`);
            }
            expect(failures).toEqual([]);
        }
    );
});

describe('components that can hold one of their own', () => {
    // A state on the outer one would reach the inner one's slots through a descendant combinator.
    it.each(['carousel', 'marquee', 'timeline'])('%s styles its slots as children', name => {
        const { css } = sass.compile(join(UI_ROOT, name, `${name}.scss`), {
            importers: [importer],
            loadPaths: [join(process.cwd(), 'node_modules')]
        });
        const reaching = new RegExp(`\\.duc-${name}--[\\w-]+[^\\s>+~,{]*\\s+[^\\s>+~{]`);
        const selectors = [...css.matchAll(/([^{};]+)\{/g)].flatMap(([, list = '']) =>
            list.split(',')
        );
        expect(selectors.filter(selector => reaching.test(selector))).toEqual([]);
    });
});

describe('custom properties in component stylesheets', () => {
    // Sass writes a custom property's value as it stands, so a bare `$name` reaches the browser and
    // the declaration is dropped without an error.
    it('read Sass variables only through #{}', () => {
        const failures = readdirSync(UI_ROOT, { withFileTypes: true, recursive: true })
            .filter(entry => entry.isFile() && entry.name.endsWith('.scss'))
            .map(entry => join(entry.parentPath, entry.name))
            .filter(file => !file.includes('node_modules'))
            .flatMap(file => {
                const source = readFileSync(file, 'utf8').replace(/^\s*\/\/.*$/gm, '');
                return [...source.matchAll(/(--[\w-]+)\s*:([^;{}]*(?:#\{[^}]*\}[^;{}]*)*);/g)]
                    .filter(([, , value = '']) => value.replace(/#\{[^}]*\}/g, '').includes('$'))
                    .map(([, name = '']) => `${file}: ${name}`);
            });
        expect(failures).toEqual([]);
    });
});

describe('component token files', () => {
    // `all-tokens()` holds a component's tokens in one flat map. A private function earns its place
    // only by looping over sizes or roles, so a name it spells out belongs in the map instead.
    it('spell out every token in `all-tokens()`, and call each private function', () => {
        const failures = readdirSync(UI_ROOT, { withFileTypes: true, recursive: true })
            .filter(entry => entry.isFile() && /^_.*-tokens\.scss$/.test(entry.name))
            .map(entry => join(entry.parentPath, entry.name))
            .filter(file => !file.includes('node_modules'))
            .flatMap(file => {
                const source = readFileSync(file, 'utf8').replace(/^\s*\/\/.*$/gm, '');
                return [...source.matchAll(/^@function (_[\w-]+)\([\s\S]*?^\}/gm)].flatMap(
                    ([body, name = '']) => [
                        ...[...body.matchAll(/^\s+['"]?([a-z][\w-]*)['"]?:/gm)].map(
                            ([, token]) => `${file}: ${name}() spells out ${token}`
                        ),
                        ...(source.split(`${name}(`).length > 2
                            ? []
                            : [`${file}: ${name}() is never called`])
                    ]
                );
            });
        expect(failures).toEqual([]);
    });
});
